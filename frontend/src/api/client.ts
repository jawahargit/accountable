// A fetch wrapper that turns the backend's error messages into thrown errors with a field and a message.

export interface FieldError {
  field: string | null;
  message: string;
}

/** Whether the server said the record doesn't exist. */
export function isNotFound(error: unknown): boolean {
  return error instanceof ApiError && error.status === 404;
}

export class ApiError extends Error {
  status: number;
  field: string | null;
  errors: FieldError[];

  constructor(status: number, message: string, field: string | null = null, errors: FieldError[] = []) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.field = field;
    this.errors = errors;
  }
}

export const OFFLINE_MESSAGE = "Can't reach Accountable's server. Check that it's running, then try again.";

type Method = "GET" | "POST" | "PATCH" | "DELETE";

export async function request<T>(method: Method, path: string, body?: unknown): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, {
      method,
      // Every request is JSON, including DELETE: the server refuses writes sent any other way.
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
      credentials: "same-origin",
    });
  } catch {
    throw new ApiError(0, OFFLINE_MESSAGE);
  }
  if (response.status === 204) return undefined as T;
  let data: unknown = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }
  if (!response.ok) {
    const d = (data ?? {}) as { detail?: string; field?: string | null; errors?: FieldError[] };
    const message =
      typeof d.detail === "string"
        ? d.detail
        : response.status >= 500 || response.status === 0
          ? OFFLINE_MESSAGE
          : "That didn't work. Please try again.";
    throw new ApiError(response.status, message, d.field ?? null, d.errors ?? []);
  }
  return data as T;
}

export function query(params: Record<string, string | number | undefined | null>): string {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== "") sp.set(k, String(v));
  }
  const s = sp.toString();
  return s ? `?${s}` : "";
}

export const api = {
  get: <T>(path: string) => request<T>("GET", path),
  post: <T>(path: string, body: unknown = {}) => request<T>("POST", path, body),
  patch: <T>(path: string, body: unknown) => request<T>("PATCH", path, body),
  delete: (path: string) => request<void>("DELETE", path),
};
