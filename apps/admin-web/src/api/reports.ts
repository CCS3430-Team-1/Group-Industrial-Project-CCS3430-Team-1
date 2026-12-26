const DEFAULT_API_BASE_URL = "/api/v1";

const FILE_NAME_PATTERN = /filename="?([^";]+)"?/i;

export interface ReportFile {
  fileName: string;
  content: Blob;
}

export class ReportApiError extends Error {
  constructor(readonly status: number) {
    super(`Report request failed with status ${status}`);
    this.name = "ReportApiError";
  }
}

function getExportUrl(): string {
  const baseUrl: string = import.meta.env.VITE_API_BASE_URL?.trim() || DEFAULT_API_BASE_URL;
  return `${baseUrl.replace(/\/+$/, "")}/reports/export`;
}

function getFileName(response: Response): string {
  const header = response.headers.get("Content-Disposition") ?? "";
  const today = new Date().toISOString().slice(0, 10);
  return FILE_NAME_PATTERN.exec(header)?.[1] ?? `donation-report-${today}.csv`;
}

export async function fetchReportCsv(): Promise<ReportFile> {
  let response: Response;
  try {
    response = await fetch(getExportUrl(), {
      method: "GET",
      credentials: "include",
      headers: { Accept: "text/csv" },
    });
  } catch {
    throw new ReportApiError(0);
  }

  const isCsv = response.headers.get("Content-Type")?.includes("text/csv") ?? false;
  if (!response.ok || !isCsv) {
    throw new ReportApiError(response.status);
  }

  return { fileName: getFileName(response), content: await response.blob() };
}
