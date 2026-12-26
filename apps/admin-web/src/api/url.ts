const DEFAULT_API_BASE_URL = "/api/v1";

export function getApiUrl(path: string): string {
  const baseUrl: string =
    import.meta.env.VITE_API_BASE_URL?.trim() || DEFAULT_API_BASE_URL;
  return `${baseUrl.replace(/\/+$/, "")}${path}`;
}
