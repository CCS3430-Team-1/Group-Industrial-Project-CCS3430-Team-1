/** Every public path in one place. Viva's success/failure URLs and the API's stub URL return here. */
export const paths = {
  home: "/",
  donation: "/donation",
  vivaSuccess: "/donation/success",
  vivaFailure: "/donation/failure",
  stubReturn: "/donation/result",
  thankYou: "/donation/thank-you",
  failed: "/donation/failed",
  cancelled: "/donation/cancelled",
} as const;

export const WELEAD_SITE_URL = "https://joinwelead.org";
