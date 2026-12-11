import axios from "axios";

let accessTokenMemory: string | null = sessionStorage.getItem("athletiq_access_token");

export function setAccessToken(token: string | null) {
  accessTokenMemory = token;
  if (token) {
    sessionStorage.setItem("athletiq_access_token", token);
  } else {
    sessionStorage.removeItem("athletiq_access_token");
  }
}

export function getAccessToken(): string | null {
  return accessTokenMemory;
}

function getCsrfCookie(): string | undefined {
  const match = document.cookie.match(/(?:^|;\s*)athletiq_csrf=([^;]+)/);
  return match ? decodeURIComponent(match[1]) : undefined;
}

export const api = axios.create({
  baseURL: "/api/v1",
  withCredentials: true,
  timeout: 20000,
});

api.interceptors.request.use((config) => {
  if (accessTokenMemory) {
    config.headers.Authorization = `Bearer ${accessTokenMemory}`;
  }
  const csrf = getCsrfCookie();
  if (csrf) {
    config.headers["X-CSRF-Token"] = csrf;
  }
  return config;
});

let refreshPromise: Promise<string | null> | null = null;

api.interceptors.response.use(
  (res) => res,
  async (error) => {
    const original = error.config;
    if (
      error.response?.status === 401 &&
      !original?._retry &&
      !String(original?.url).includes("/auth/login") &&
      !String(original?.url).includes("/auth/refresh")
    ) {
      original._retry = true;
      try {
        if (!refreshPromise) {
          refreshPromise = api
            .post("/auth/refresh")
            .then((r) => {
              const newToken = r.data?.data?.accessToken ?? null;
              setAccessToken(newToken);
              return newToken;
            })
            .catch(() => {
              setAccessToken(null);
              return null;
            })
            .finally(() => {
              refreshPromise = null;
            });
        }
        const token = await refreshPromise;
        if (token) {
          original.headers.Authorization = `Bearer ${token}`;
          return api(original);
        }
      } catch {
        setAccessToken(null);
      }
    }
    return Promise.reject(error);
  }
);

export function extractApiError(err: unknown): string {
  if (axios.isAxiosError(err)) {
    const data = err.response?.data as { error?: { message?: string } } | undefined;
    if (data?.error?.message) return data.error.message;
    if (err.message) return err.message;
  }
  if (err instanceof Error) return err.message;
  return "An unexpected error occurred";
}
