/** Path of the demo on its host, with a slash at both ends. Set by build.mjs. */
declare const __DEMO_BASE__: string;
export const DEMO_BASE = __DEMO_BASE__;

export const links = {
  donate: DEMO_BASE,
  staff: `${DEMO_BASE}staff/`,
  checkout: `${DEMO_BASE}checkout/`,
  inbox: `${DEMO_BASE}inbox/`,
};

export const absolute = (path: string) => new URL(path, window.location.origin).href;
