import { Button } from "@welead/ui";
import { useState } from "react";
import { fetchReportCsv, ReportApiError } from "../api/reports";
import { downloadFile } from "./downloadFile";

const UNREACHABLE_STATUSES = [0, 404, 502, 503, 504];

function getExportErrorMessage(err: unknown): string {
  const status = err instanceof ReportApiError ? err.status : null;

  if (status !== null && UNREACHABLE_STATUSES.includes(status)) {
    return "Can't reach the reporting API. Try again later.";
  }
  if (status === 401) {
    return "Your session has ended. Please sign in again.";
  }
  if (status === 403) {
    return "You don't have access to this export.";
  }
  return "The export failed. Please try again.";
}

export function ExportCsvButton() {
  const [isExporting, setIsExporting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleExport = async () => {
    setIsExporting(true);
    setErrorMessage(null);
    try {
      const file = await fetchReportCsv();
      downloadFile(file.fileName, file.content);
    } catch (err) {
      setErrorMessage(getExportErrorMessage(err));
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <>
      <Button variant="secondary" size="sm" loading={isExporting} onClick={handleExport}>
        Export CSV
      </Button>
      {errorMessage && (
        <div className="report-error" role="alert">
          <span>{errorMessage}</span>
          <button
            type="button"
            className="report-error__close"
            aria-label="Close message"
            onClick={() => setErrorMessage(null)}
          >
            ×
          </button>
        </div>
      )}
    </>
  );
}
