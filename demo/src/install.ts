import { answer, isApiCall } from "./api.js";
import { addBar } from "./bar.js";

/** Imported before each site starts (build.mjs): calls to the API are answered in the browser. */
const realFetch = window.fetch.bind(window);
window.fetch = async (input, init) => {
  const url = new URL(input instanceof Request ? input.url : input, window.location.href);
  if (!isApiCall(url)) return realFetch(input, init);
  const response = await answer(new Request(input instanceof Request ? input : url, init));
  init?.signal?.throwIfAborted();
  return response;
};

addBar();
