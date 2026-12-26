import type { components } from "../../../packages/api-client/src/generated/openapi";

export type Donation = components["schemas"]["AdminDonation"];

export type DonationList = components["schemas"]["DonationPage"];

export type OptIn = components["schemas"]["OptIn"];

export type OptInList = components["schemas"]["OptInPage"];

export type Subscription = components["schemas"]["AdminSubscription"];

export type SubscriptionList =
  components["schemas"]["AdminSubscriptionPage"];

export type Locale = components["schemas"]["Locale"];

export type PageContent = components["schemas"]["PageContent"];

export type DonationStatus = components["schemas"]["DonationStatus"];

export type DonationType = components["schemas"]["DonationType"];

export interface DonationFilterValues {
  search: string;
  status: DonationStatus | "";
  type: DonationType | "";
  fromDate: string;
  toDate: string;
}

export interface DonationQuery extends DonationFilterValues {
  page: number;
  pageSize: number;
}

export interface ListQuery {
  search: string;
  page: number;
  pageSize: number;
}
