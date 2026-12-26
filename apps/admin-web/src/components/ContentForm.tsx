import { useState, type FormEvent } from "react";
import {
  Button,
  FormErrorSummary,
  Input,
  Stack,
  TextArea,
  type FormErrorItem,
} from "@welead/ui";
import { saveContent } from "../api/content";
import { ApiError } from "../api/request";
import { formatDateTime, formatIban, normalizeIban } from "../format";
import type { Locale, PageContent } from "../types";
import { ConfirmDialog } from "./ConfirmDialog";

const MAX_WHY_DONATE_LENGTH = 2000;

const IMPACT_ROWS = [0, 1];

const OTHER_LANGUAGE: Record<Locale, string> = { en: "Greek", el: "English" };

const FIELD_LABEL: Record<string, string> = {
  whyDonate: "Why donate",
  value0: "Impact number 1",
  label0: "Description 1",
  value1: "Impact number 2",
  label1: "Description 2",
  iban: "IBAN",
  accountHolder: "Account holder",
};

interface ContentFormProps {
  content: PageContent;
  onHasChangesChange: (hasChanges: boolean) => void;
}

interface SaveProblem {
  message?: string;
  fields: Record<string, string>;
}

const NO_PROBLEM: SaveProblem = { fields: {} };

type FormValues = Record<string, string>;

function toFormValues(content: PageContent): FormValues {
  const [first, second] = content.impactNumbers;
  return {
    whyDonate: content.whyDonate,
    value0: first?.value ?? "",
    label0: first?.label ?? "",
    value1: second?.value ?? "",
    label1: second?.label ?? "",
    iban: formatIban(content.iban),
    accountHolder: content.accountHolder,
  };
}

function getFilledRows(values: FormValues): number[] {
  return IMPACT_ROWS.filter(
    (row) => values[`value${row}`]?.trim() || values[`label${row}`]?.trim(),
  );
}

function toPageContent(locale: Locale, values: FormValues): PageContent {
  return {
    locale,
    whyDonate: values.whyDonate ?? "",
    impactNumbers: getFilledRows(values).map((row) => ({
      value: values[`value${row}`] ?? "",
      label: values[`label${row}`] ?? "",
    })),
    iban: normalizeIban(values.iban ?? ""),
    accountHolder: values.accountHolder ?? "",
  };
}

function getFieldName(apiField: string, filledRows: number[]): string {
  const [name = "", index, part] = apiField.split(".");
  if (name !== "impactNumbers" || !part) return name;
  return `${part}${filledRows[Number(index)]}`;
}

function getSaveProblem(error: unknown, values: FormValues): SaveProblem {
  const status = error instanceof ApiError ? error.status : undefined;
  const details = error instanceof ApiError ? error.details : [];

  if (status === 400 && details.length > 0) {
    const filledRows = getFilledRows(values);
    return {
      fields: Object.fromEntries(
        details.map(({ field = "", message }) => [
          getFieldName(field, filledRows),
          message,
        ]),
      ),
    };
  }
  if (status === 0) {
    return {
      message: "Can't reach the server. Check your connection and try again.",
      fields: {},
    };
  }
  if (status === 401) {
    return {
      message:
        "Your session has ended. Sign in again in a new tab, then save here.",
      fields: {},
    };
  }
  if (status === 403) {
    return {
      message: "Your account doesn't have access to this page.",
      fields: {},
    };
  }
  return {
    message: "Something went wrong. Please try again.",
    fields: {},
  };
}

export function ContentForm({ content, onHasChangesChange }: ContentFormProps) {
  const [savedContent, setSavedContent] = useState(content);
  const [values, setValues] = useState(() => toFormValues(content));
  const [problem, setProblem] = useState(NO_PROBLEM);
  const [savedMessage, setSavedMessage] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isConfirmingIban, setIsConfirmingIban] = useState(false);

  const savedValues = toFormValues(savedContent);
  const hasChanges = Object.keys(values).some(
    (name) => values[name] !== savedValues[name],
  );
  const nextContent = toPageContent(content.locale, values);
  const isNewIban = nextContent.iban !== savedContent.iban;
  const errors: FormErrorItem[] = Object.entries(problem.fields).map(
    ([name, message]) => ({
      field: FIELD_LABEL[name] ?? name,
      message,
      ...(FIELD_LABEL[name] ? { fieldId: `content-${name}` } : {}),
    }),
  );

  const getFieldProps = (name: string) => ({
    id: `content-${name}`,
    label: FIELD_LABEL[name],
    value: values[name],
    error: problem.fields[name],
    disabled: isSaving,
    onChange: (event: { target: { value: string } }) => {
      const nextValues = { ...values, [name]: event.target.value };
      setValues(nextValues);
      setSavedMessage(null);
      onHasChangesChange(
        Object.keys(nextValues).some(
          (key) => nextValues[key] !== savedValues[key],
        ),
      );
    },
  });

  const save = async () => {
    setIsConfirmingIban(false);
    setIsSaving(true);
    setProblem(NO_PROBLEM);
    setSavedMessage(null);
    try {
      const nextSavedContent = await saveContent(nextContent);
      setSavedContent(nextSavedContent);
      setValues(toFormValues(nextSavedContent));
      setSavedMessage(
        isNewIban
          ? `Saved. Make sure the ${OTHER_LANGUAGE[content.locale]} page has the same IBAN.`
          : "Saved. The donation page can take up to a minute to update.",
      );
      onHasChangesChange(false);
    } catch (error) {
      setProblem(getSaveProblem(error, values));
    } finally {
      setIsSaving(false);
    }
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSaving || !hasChanges) return;
    if (isNewIban) {
      setIsConfirmingIban(true);
      return;
    }
    void save();
  };

  return (
    <>
      <form onSubmit={handleSubmit} noValidate>
        <Stack gap="lg">
          <FormErrorSummary
            title="Unable to save"
            message={problem.message}
            errors={errors}
          />

          <TextArea
            {...getFieldProps("whyDonate")}
            rows={8}
            hint={`${values.whyDonate?.length ?? 0} / ${MAX_WHY_DONATE_LENGTH} characters. Leave an empty line to start a new paragraph.`}
          />

          {IMPACT_ROWS.map((row) => (
            <div key={row} className="admin-impact-number">
              <Input
                {...getFieldProps(`value${row}`)}
                placeholder="9,500+"
                hint="Up to 20 characters."
              />
              <Input
                {...getFieldProps(`label${row}`)}
                placeholder="people in our community"
                hint="Up to 100 characters. Empty both boxes to hide this number."
              />
            </div>
          ))}

          <Input
            {...getFieldProps("iban")}
            autoComplete="off"
            hint="Donors send money to this account. Change it in both languages."
          />

          <Input {...getFieldProps("accountHolder")} hint="Up to 120 characters." />

          <Stack direction="horizontal" align="center" gap="md" wrap>
            <Button type="submit" loading={isSaving} disabled={!hasChanges}>
              Save changes
            </Button>
            <p className="admin-page-description" role="status">
              {savedMessage ??
                (hasChanges
                  ? "You have unsaved changes."
                  : savedContent.updatedAt &&
                    `Last changed ${formatDateTime(savedContent.updatedAt)}.`)}
            </p>
          </Stack>
        </Stack>
      </form>

      {isConfirmingIban && (
        <ConfirmDialog
          title="Change the bank account?"
          confirmLabel="Change account"
          onConfirm={() => void save()}
          onCancel={() => setIsConfirmingIban(false)}
        >
          <p>Old: {formatIban(savedContent.iban)}</p>
          <p>New: {formatIban(nextContent.iban)}</p>
          <p>Donors will send money to the new account.</p>
        </ConfirmDialog>
      )}
    </>
  );
}
