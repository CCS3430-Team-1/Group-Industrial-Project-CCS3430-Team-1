import js from "@eslint/js";
import i18next from "eslint-plugin-i18next";
import reactHooks from "eslint-plugin-react-hooks";
import globals from "globals";
import tseslint from "typescript-eslint";

export default tseslint.config(
  { ignores: ["dist", "coverage"] },
  {
    files: ["**/*.{ts,tsx}"],
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    languageOptions: { globals: globals.browser },
    plugins: { "react-hooks": reactHooks },
    rules: reactHooks.configs.recommended.rules,
  },
  {
    // Every text a donor can see goes through i18n keys (src/i18n/locales).
    // jsx-only also checks attributes such as alt, title and aria-label.
    files: ["src/**/*.tsx"],
    ignores: ["src/**/*.test.tsx", "src/test/**"],
    plugins: { i18next },
    rules: {
      "i18next/no-literal-string": [
        "error",
        {
          mode: "jsx-only",
          "jsx-attributes": {
            exclude: [
              "className", "style", "type", "key", "id", "width", "height",
              "to", "href", "src", "rel", "target", "lang", "role", "path", "element",
              "viewBox", "fill", "stroke", "strokeWidth", "strokeLinecap", "strokeLinejoin",
              "d", "cx", "cy", "r", "x1", "x2", "y1", "y2", "points", "xmlns",
              "aria-hidden", "focusable", "inputMode", "autoComplete", "name", "value",
              // @welead/ui option props
              "variant", "tone", "size", "maxWidth", "gap", "direction", "align", "justify",
              // This app's option props: the return URL's outcome, a heading level
              "result", "titleAs",
            ],
          },
        },
      ],
    },
  },
);
