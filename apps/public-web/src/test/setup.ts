import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach, beforeEach, vi } from "vitest";
import "../i18n";
import { mockApi } from "./api";

// jsdom has no scrolling; ScrollRestoration calls it on every navigation.
window.scrollTo = vi.fn() as unknown as typeof window.scrollTo;

// Every test starts with an API that serves the page content.
beforeEach(() => {
  mockApi();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
