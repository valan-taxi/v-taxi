let csrfTokenMemory = "";
let unauthorizedHandler = null;

export function setCsrfToken(token) {
  csrfTokenMemory = token || "";
}

export function setUnauthorizedHandler(fn) {
  unauthorizedHandler = fn;
}

export async function adminFetch(path, options = {}) {
  const method = (options.method || "GET").toUpperCase();
  const headers = {
    Accept: "application/json",
    ...(options.headers || {}),
  };

  if (options.body && !(options.body instanceof FormData)) {
    headers["Content-Type"] = "application/json";
  }

  if (!["GET", "HEAD", "OPTIONS"].includes(method) && csrfTokenMemory) {
    headers["X-CSRF-Token"] = csrfTokenMemory;
  }

  const res = await fetch(`/api/admin${path}`, {
    ...options,
    method,
    headers,
    credentials: "include",
    body:
      options.body && typeof options.body !== "string" && !(options.body instanceof FormData)
        ? JSON.stringify(options.body)
        : options.body,
  });

  if (res.status === 401 && unauthorizedHandler && !path.startsWith("/auth/login")) {
    unauthorizedHandler();
  }

  const contentType = res.headers.get("content-type") || "";
  const data = contentType.includes("application/json")
    ? await res.json().catch(() => ({}))
    : await res.text();

  if (!res.ok) {
    const message =
      (typeof data === "object" && data?.error) ||
      `Request failed (${res.status})`;
    const err = new Error(message);
    err.status = res.status;
    throw err;
  }

  return data;
}

export async function downloadAdminCsv(path, filename = "export.csv") {
  const res = await fetch(`/api/admin${path}`, {
    method: "GET",
    credentials: "include",
  });
  if (res.status === 401 && unauthorizedHandler) {
    unauthorizedHandler();
    throw new Error("Session expired");
  }
  if (!res.ok) {
    const errData = await res.json().catch(() => ({}));
    throw new Error(errData.error || "Failed to export CSV");
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
