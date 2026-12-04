# `@welead/ui`

Shared UI component library and WE LEAD brand tokens used by both `apps/public-web` and `apps/admin-web`.

## Installation & Styles

Both front-end apps reference this package locally (`"@welead/ui": "file:../../packages/ui"`). Import the stylesheet once in your app entry point:

```ts
import "@welead/ui/styles.css";
```

## Components

- **Buttons:** `Button`, `ButtonGroup`
- **Inputs:** `Input`, `TextArea`, `Select`, `Checkbox`
- **Form errors:** `FieldError`, `FormErrorSummary` (`FormError`)
- **Tables:** `Table`, `TablePagination`
- **Layout:** `PageLayout`, `HeaderBar`, `FooterBar`, `Container`, `Card`, `Stack`
- **Status:** `StatusBadge`

## Scripts

```bash
npm run lint
npm run typecheck
npm test
npm run build
```
