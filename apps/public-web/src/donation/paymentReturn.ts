import { useCallback, useEffect, useState } from "react";
import {
  ApiError,
  getDonationStatus,
  reportPaymentReturn,
  type DonationStatusView,
  type PaymentReturn,
} from "../api/client";
import type { StatusTone } from "../components/StatusIcon";
import { paths } from "../routes";

/** Viva's order code (`s` on the return URL), as `PaymentReturn.orderCode` in the contract. */
const ORDER_CODE = /^[0-9]{10,20}$/;
/** `DonationRef` in the contract. */
const DONATION_REF = /^[A-Za-z0-9_-]{12,32}$/;

/** Time between status checks while the payment is still being confirmed. */
export const POLL_INTERVAL_MS = 2000;
/** Checks before the page stops waiting (about 40 seconds) and says the e-mail will follow. */
export const MAX_POLLS = 20;
/** Quiet retries of the return report after a server error or a dropped connection, before the page gives up. */
export const REPORT_RETRIES = 2;
export const REPORT_RETRY_MS = 1000;

export type FinalStatus = Exclude<DonationStatusView["status"], "PENDING">;

const TONE: Record<FinalStatus, StatusTone> = {
  PAID: "success",
  FAILED: "failed",
  CANCELLED: "cancelled",
};

const RESULT_PATH: Record<StatusTone, string> = {
  success: paths.thankYou,
  failed: paths.failed,
  cancelled: paths.cancelled,
};

export function isFinal(status: DonationStatusView["status"]): status is FinalStatus {
  return status !== "PENDING";
}

export function toneOf(status: FinalStatus): StatusTone {
  return TONE[status];
}

export function isDonationRef(ref: string | null): ref is string {
  return ref !== null && DONATION_REF.test(ref);
}

/** What the result pages get from the return page: the donation, so they need not ask again. */
export interface ResultState {
  donation: DonationStatusView;
}

/** `/donation/thank-you?ref=…` and friends. The ref lets the page show the summary after a reload. */
export function resultLink(donation: DonationStatusView & { status: FinalStatus }): string {
  return `${RESULT_PATH[toneOf(donation.status)]}?ref=${encodeURIComponent(donation.ref)}`;
}

export type ReturnState =
  | { phase: "checking" }
  | { phase: "done"; donation: DonationStatusView & { status: FinalStatus } }
  /** Still PENDING after MAX_POLLS checks: the webhook has not arrived yet. */
  | { phase: "slow" }
  /** No usable order code in the URL, or the API does not know it. */
  | { phase: "unknown" }
  /** The return could not be reported (offline, server error). */
  | { phase: "error" };

/**
 * The donor is back from the hosted checkout. Reports the return to the API
 * (`POST /payments/return`; `failure` cancels a still-pending donation),
 * then, because only the provider's webhook marks a donation PAID, checks
 * `GET /donations/{ref}/status` every POLL_INTERVAL_MS until it is final.
 * `retry` starts over: after an error, or to keep waiting after "slow".
 */
export function usePaymentReturn(
  result: PaymentReturn["result"],
  orderCode: string | null,
): { state: ReturnState; retry: () => void } {
  const [attempt, setAttempt] = useState(0);
  const valid = orderCode !== null && ORDER_CODE.test(orderCode);
  const key = `${result}#${orderCode}#${attempt}`;
  // Stored with the run it belongs to, so a retry shows "checking" until its own answer arrives.
  const [outcome, setOutcome] = useState<{ key: string; state: ReturnState } | null>(null);

  useEffect(() => {
    if (!valid) return;
    const controller = new AbortController();
    const { signal } = controller;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let polls = 0;
    const finish = (state: ReturnState) => {
      if (!signal.aborted) setOutcome({ key, state });
    };

    const next = (ref: string) => {
      if (polls >= MAX_POLLS) return finish({ phase: "slow" });
      polls += 1;
      timer = setTimeout(() => {
        getDonationStatus(ref, signal).then(settle, (error: unknown) => {
          if (signal.aborted) return;
          if (error instanceof ApiError && error.status === 404) finish({ phase: "unknown" });
          else next(ref); // A dropped check is not an answer: keep waiting.
        });
      }, POLL_INTERVAL_MS);
    };

    const settle = (donation: DonationStatusView) => {
      if (signal.aborted) return;
      if (isFinal(donation.status)) finish({ phase: "done", donation: { ...donation, status: donation.status } });
      else next(donation.ref);
    };

    // The donor may have just paid: a single server error or dropped
    // connection should not end on "we couldn't check". The report is safe to repeat.
    const report = (retriesLeft: number) => {
      reportPaymentReturn({ orderCode: orderCode!, result }, signal).then(settle, (error: unknown) => {
        if (signal.aborted) return;
        if (error instanceof ApiError && (error.status === 404 || error.status === 400)) {
          return finish({ phase: "unknown" });
        }
        if (retriesLeft > 0) timer = setTimeout(() => report(retriesLeft - 1), REPORT_RETRY_MS);
        else finish({ phase: "error" });
      });
    };
    report(REPORT_RETRIES);

    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [valid, orderCode, result, key]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);

  let state: ReturnState;
  if (!valid) state = { phase: "unknown" };
  else state = outcome?.key === key ? outcome.state : { phase: "checking" };
  return { state, retry };
}
