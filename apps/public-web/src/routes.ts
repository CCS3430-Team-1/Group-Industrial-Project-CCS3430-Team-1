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
  /** The cancel link in the first e-mail of a monthly donation (the API's CANCEL_PAGE_URL). */
  cancelMonthly: "/donation/cancel",
  privacy: "/privacy",
} as const;

export const WELEAD_SITE_URL = "https://joinwelead.org";
export const WELEAD_ABOUT_URL = "https://joinwelead.org/about-us";
/** Where WE LEAD asks bank-transfer donors to send their transfer details (#6). */
export const WELEAD_CONTACT_EMAIL = "hello@joinwelead.org";
