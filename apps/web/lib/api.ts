export class ApiError extends Error {
  constructor(public status: number, detail: string) { super(detail); }
}

let refreshing: Promise<boolean> | undefined;
function refresh() {
  refreshing ||= fetch("/api/v1/auth/refresh", { method: "POST" })
    .then(response => response.ok)
    .finally(() => { refreshing = undefined; });
  return refreshing;
}

export async function api<T>(path: string, options: RequestInit = {}, retry = true): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api/v1${path}`, { cache: "no-store", ...options });
    if (response.status === 401 && retry && await refresh()) {
      response = await fetch(`/api/v1${path}`, { cache: "no-store", ...options });
    }
  } catch (error) {
    if (options.signal?.aborted) throw error;
    throw new ApiError(0, "The workspace API is unreachable. Check your connection.");
  }
  if (!response.ok) {
    const value = await response.json().catch(() => null);
    const description = typeof value?.detail === "string" ? value.detail : value?.detail?.[0]?.msg;
    throw new ApiError(response.status, description || `The request failed (${response.status}).`);
  }
  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}

export function json(method: string, data: object): RequestInit {
  return { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) };
}

export function download(filename: string, value: string, type = "text/plain") {
  const url = URL.createObjectURL(new Blob([value], { type }));
  const element = document.createElement("a");
  element.href = url;
  element.download = filename;
  element.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function describe(error: unknown) { return error instanceof Error ? error.message : "Something went wrong. Try again."; }
