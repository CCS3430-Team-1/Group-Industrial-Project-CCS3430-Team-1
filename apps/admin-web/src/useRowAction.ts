import { useState } from "react";
import { ApiError } from "./api/request";
import { useAuth } from "./auth/AuthContext";
import type { ApiDataState } from "./useApiData";

interface RowActionOptions<Row> {
  list: ApiDataState<{ items: Row[]; page: number }>;
  run: (row: Row) => Promise<void>;
  onPageChange: (page: number) => void;
}

export interface RowAction<Row> {
  /** The row that waits for a confirmation. */
  selected: Row | null;
  busyRow: Row | null;
  doneRow: Row | null;
  errorMessage: string | null;
  select: (row: Row) => void;
  cancel: () => void;
  confirm: () => Promise<void>;
}

function getErrorMessage(error: unknown): string {
  if (error instanceof ApiError && error.status === 0) {
    return "Can't reach the server. Check your connection and try again.";
  }
  if (error instanceof ApiError && error.status === 403) {
    return "Your account isn't allowed to do this.";
  }
  return "Something went wrong. Please try again.";
}

/** An action that takes a row off a list, after a confirmation. */
export function useRowAction<Row>({
  list,
  run,
  onPageChange,
}: RowActionOptions<Row>): RowAction<Row> {
  const { refreshSession } = useAuth();
  const [selected, setSelected] = useState<Row | null>(null);
  const [busyRow, setBusyRow] = useState<Row | null>(null);
  const [doneRow, setDoneRow] = useState<Row | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const select = (row: Row) => {
    setDoneRow(null);
    setErrorMessage(null);
    setSelected(row);
  };

  const confirm = async () => {
    if (!selected) return;
    setSelected(null);
    setBusyRow(selected);
    try {
      await run(selected);
      setDoneRow(selected);
      // The page is empty now if this was its only row.
      if (list.data?.items.length === 1 && list.data.page > 1) {
        onPageChange(list.data.page - 1);
      } else {
        list.retry();
      }
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        await refreshSession();
        return;
      }
      setErrorMessage(getErrorMessage(error));
    } finally {
      setBusyRow(null);
    }
  };

  return {
    selected,
    busyRow,
    doneRow,
    errorMessage,
    select,
    cancel: () => setSelected(null),
    confirm,
  };
}
