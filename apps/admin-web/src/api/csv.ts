import { getApiUrl } from "./url";

const FILE_NAME_PATTERN = /filename="?([^";]+)"?/i;

export interface CsvFile {
  fileName: string;
  content: Blob;
}

export class CsvApiError extends Error {
  constructor(readonly status: number) {
    super(`CSV request failed with status ${status}`);
    this.name = "CsvApiError";
  }
}

function getFileName(response: Response, name: string): string {
  const header = response.headers.get("Content-Disposition") ?? "";
  const today = new Date().toISOString().slice(0, 10);
  return FILE_NAME_PATTERN.exec(header)?.[1] ?? `${name}-${today}.csv`;
}

export async function fetchCsv(path: string, name: string): Promise<CsvFile> {
  let response: Response;
  try {
    response = await fetch(getApiUrl(path), {
      method: "GET",
      credentials: "include",
      headers: { Accept: "text/csv" },
    });
  } catch {
    throw new CsvApiError(0);
  }

  const contentType = response.headers.get("Content-Type") ?? "";
  if (!response.ok || !contentType.includes("text/csv")) {
    throw new CsvApiError(response.status);
  }

  return {
    fileName: getFileName(response, name),
    content: await response.blob(),
  };
}
