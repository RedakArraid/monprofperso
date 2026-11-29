const SESSION_KEY = "mpp_web_session";
const ROLE_KEY = "mpp_user_role";
export const webSessionHeaders = { "X-MPP-Web-Client": "1" };

if (typeof window !== "undefined") {
  localStorage.removeItem("mpp_user_jwt");
  localStorage.removeItem("mpp_admin_jwt");
}

export function apiBase() {
  if (import.meta.env.VITE_API_BASE) return import.meta.env.VITE_API_BASE as string;
  if (typeof window === "undefined") return "";
  const h = window.location.hostname;
  if (h === "localhost" || h === "127.0.0.1") return "http://localhost:8099";
  return window.location.origin;
}

export const tokenStore = {
  get: () => localStorage.getItem(SESSION_KEY),
  set: (marker: string, role?: string) => {
    localStorage.setItem(SESSION_KEY, marker);
    if (role) localStorage.setItem(ROLE_KEY, role);
  },
  role: () => localStorage.getItem(ROLE_KEY),
  clear: () => {
    localStorage.removeItem(SESSION_KEY);
    localStorage.removeItem(ROLE_KEY);
    localStorage.removeItem("mpp_admin_jwt");
    sessionStorage.removeItem("mpp_payment_session");
    sessionStorage.removeItem("mpp_payment_id");
    sessionStorage.removeItem("mpp_course_id");
    sessionStorage.removeItem("mpp_booking_price");
  },
};

export class ApiError extends Error {
  status: number;
  data: unknown;
  constructor(message: string, status: number, data: unknown) {
    super(message);
    this.status = status;
    this.data = data;
  }
}

export async function api<T = unknown>(
  path: string,
  opts: Omit<RequestInit, "body"> & { body?: unknown } = {},
): Promise<T> {
  const headers: Record<string, string> = {
    ...(opts.headers as Record<string, string> | undefined),
    ...webSessionHeaders,
  };
  let body: BodyInit | undefined;
  if (opts.body !== undefined && opts.body !== null) {
    headers["Content-Type"] = "application/json";
    body = typeof opts.body === "string" ? opts.body : JSON.stringify(opts.body);
  }
  const { body: _ignored, ...rest } = opts;
  let res: Response;
  try {
    res = await fetch(apiBase() + path, {
      ...rest,
      method: opts.method || "GET",
      credentials: "include",
      cache: "no-store",
      headers,
      body,
    });
  } catch {
    throw new ApiError("Impossible de joindre l'API.", 0, null);
  }
  if (res.status === 204) return null as T;
  const text = await res.text();
  let data: unknown = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = { raw: text };
    }
  }
  if (!res.ok) {
    const d = data as { message?: string; error?: string } | null;
    throw new ApiError(d?.message || d?.error || `Erreur ${res.status}`, res.status, data);
  }
  return data as T;
}
