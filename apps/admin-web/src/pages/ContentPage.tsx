import { useState } from "react";
import {
  Button,
  Card,
  FormErrorSummary,
  Select,
  Stack,
  type SelectOption,
} from "@welead/ui";
import { fetchContent } from "../api/content";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { ContentForm } from "../components/ContentForm";
import type { Locale } from "../types";
import { useApiData } from "../useApiData";
import { useUnsavedChanges } from "../useUnsavedChanges";

const LOCALE_OPTIONS: SelectOption[] = [
  { value: "en", label: "English" },
  { value: "el", label: "Greek" },
];

export function ContentPage() {
  const [locale, setLocale] = useState<Locale>("en");
  const [nextLocale, setNextLocale] = useState<Locale | null>(null);
  const [hasChanges, setHasChanges] = useState(false);
  const {
    data: content,
    errorMessage,
    isLoading,
    retry,
  } = useApiData(locale, fetchContent);
  const blocker = useUnsavedChanges(hasChanges);

  const switchLocale = (newLocale: Locale) => {
    setNextLocale(null);
    setHasChanges(false);
    setLocale(newLocale);
  };

  const handleLocaleChange = (newLocale: Locale) => {
    if (hasChanges) {
      setNextLocale(newLocale);
      return;
    }
    switchLocale(newLocale);
  };

  return (
    <Stack gap="md">
      <Stack direction="horizontal" align="center" justify="between" wrap>
        <div>
          <h1 className="admin-page-heading">Page content</h1>
          <p className="admin-page-description">
            Change the texts, impact numbers and bank account on the donation
            page.
          </p>
        </div>
        <span className="admin-role">Manager access</span>
      </Stack>

      <Card
        title="Donation page content"
        subtitle="Each language is saved separately."
      >
        <Stack gap="lg" className="admin-content-form">
          <Select
            id="content-locale"
            label="Language"
            options={LOCALE_OPTIONS}
            value={locale}
            onChange={(event) =>
              handleLocaleChange(event.target.value as Locale)
            }
          />

          {errorMessage && (
            <Stack gap="md" align="start">
              <FormErrorSummary
                title="Unable to load the content"
                message={errorMessage}
              />
              <Button
                variant="secondary"
                size="sm"
                loading={isLoading}
                onClick={retry}
              >
                Try again
              </Button>
            </Stack>
          )}
          {!errorMessage && isLoading && (
            <p className="admin-page-description" role="status">
              Loading content...
            </p>
          )}
          {content && !isLoading && (
            <ContentForm
              key={content.locale}
              content={content}
              onHasChangesChange={setHasChanges}
            />
          )}
        </Stack>
      </Card>

      {nextLocale && (
        <ConfirmDialog
          title="Switch language?"
          confirmLabel="Switch language"
          onConfirm={() => switchLocale(nextLocale)}
          onCancel={() => setNextLocale(null)}
        >
          <p>You have unsaved changes. They will be lost.</p>
        </ConfirmDialog>
      )}
      {blocker.state === "blocked" && (
        <ConfirmDialog
          title="Leave this page?"
          confirmLabel="Leave page"
          onConfirm={blocker.proceed}
          onCancel={blocker.reset}
        >
          <p>You have unsaved changes. They will be lost.</p>
        </ConfirmDialog>
      )}
    </Stack>
  );
}
