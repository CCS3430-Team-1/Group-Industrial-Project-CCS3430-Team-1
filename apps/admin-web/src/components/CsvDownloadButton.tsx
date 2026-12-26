import { useState } from "react";
import { Button } from "@welead/ui";
import { CsvApiError, fetchCsv } from "../api/csv";
import { useAuth } from "../auth/AuthContext";
import { saveFile } from "../saveFile";

const UNREACHABLE_STATUSES = [0, 404, 502, 503, 504];

interface CsvDownloadButtonProps {
  path: string;
  name: string;
  disabled?: boolean;
}

function getExportErrorMessage(error: unknown): string {
  const status = error instanceof CsvApiError ? error.status : null;

  if (status !== null && UNREACHABLE_STATUSES.includes(status)) {
    return "Can't reach the server. Try again later.";
  }
  if (status === 403) {
    return "You don't have access to this export.";
  }
  return "The export failed. Please try again.";
}

export function CsvDownloadButton({
  path,
  name,
  disabled = false,
}: CsvDownloadButtonProps) {
  const { refreshSession } = useAuth();
  const [isExporting, setIsExporting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleExport = async () => {
    setIsExporting(true);
    setErrorMessage(null);
    try {
      const file = await fetchCsv(path, name);
      saveFile(file.fileName, file.content);
    } catch (error) {
      if (error instanceof CsvApiError && error.status === 401) {
        await refreshSession();
        return;
      }
      setErrorMessage(getExportErrorMessage(error));
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <>
      <Button
        variant="secondary"
        size="sm"
        disabled={disabled}
        loading={isExporting}
        onClick={handleExport}
      >
        Export CSV
      </Button>
      {errorMessage && (
        <div className="admin-export-error" role="alert">
          <span>{errorMessage}</span>
          <button
            type="button"
            className="admin-export-error__close"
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
