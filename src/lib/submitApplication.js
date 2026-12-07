/**
 * Public website submission API clients.
 * Connects public forms directly to the persistent backend database.
 */

async function postJson(url, payload) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);

  try {
    const res = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(data.error || `Request failed (${res.status})`);
      err.status = res.status;
      err.referenceCode = data.referenceCode;
      throw err;
    }
    return data;
  } finally {
    clearTimeout(timer);
  }
}

export async function submitEnquiry(values) {
  const data = await postJson("/api/public/enquiries", {
    ...values,
    submittedAt: new Date().toISOString(),
  });
  return { delivered: true, ...data };
}

export async function submitApplication(kind, values) {
  const endpoint =
    kind === "partner" ? "/api/public/partners" : "/api/public/drivers";
  const data = await postJson(endpoint, {
    type: kind,
    submittedAt: new Date().toISOString(),
    source: typeof window !== "undefined" ? window.location.href : "",
    ...values,
  });
  return { delivered: true, ...data };
}

export async function submitContact(values) {
  const data = await postJson("/api/public/contacts", {
    ...values,
    submittedAt: new Date().toISOString(),
  });
  return { delivered: true, ...data };
}
