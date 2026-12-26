import { Button, Card, FormErrorSummary, Stack } from "@welead/ui";
import { useState } from "react";
import { AuthApiError } from "../api/auth";
import { reportsApi, type CsvFile } from "../api/reportsClient";
import { useAuth } from "../auth/AuthContext";

function saveFile({ filename, content }: CsvFile) {
  const url = URL.createObjectURL(content);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  // Some browsers start reading the file only after the click has been handled.
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** Downloads the monthly figures as a CSV file. For managers and reporters. */
export function ReportExport() {
  const { refreshSession } = useAuth();
  const [isExporting, setIsExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleExport = async () => {
    setIsExporting(true);
    setError(null);
    try {
      saveFile(await reportsApi.exportCsv());
    } catch (err) {
      if (err instanceof AuthApiError && err.status === 401) {
        // The session has ended: the route guard asks them to sign in and brings them back here.
        await refreshSession();
        return;
      }
      setError(err instanceof AuthApiError ? err.message : "Unable to export the figures.");
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <Card
      title="Monthly figures"
      subtitle="A CSV file with the number and amount of one-off and monthly donations in each month. Amounts are in cents."
    >
      <Stack gap="sm" align="start">
        <Button variant="secondary" loading={isExporting} onClick={handleExport}>
          Export CSV
        </Button>
        <FormErrorSummary title="The file was not downloaded" message={error} />
      </Stack>
    </Card>
  );
}
