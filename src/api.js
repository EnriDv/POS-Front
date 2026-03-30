const parseResponseBody = async (response) => {
  if (response.status === 204) {
    return {};
  }

  const text = await response.text();
  if (!text) {
    return {};
  }

  try {
    return JSON.parse(text);
  } catch {
    return { raw: text };
  }
};

const buildErrorMessage = (response, payload) => {
  if (payload && typeof payload === "object") {
    const directMessage = payload.message || payload.title || payload.error || payload.detail;
    if (directMessage) {
      return directMessage;
    }

    if (typeof payload.raw === "string" && payload.raw.trim()) {
      return payload.raw;
    }
  }

  return `HTTP ${response.status}`;
};

const request = async (baseUrl, path, options = {}) => {
  const response = await fetch(`${baseUrl}${path}`, options);
  const payload = await parseResponseBody(response);

  if (!response.ok) {
    const error = new Error(buildErrorMessage(response, payload));
    error.status = response.status;
    error.payload = payload;
    throw error;
  }

  return payload;
};

export const createApi = (baseUrl) => ({
  get: (path) => request(baseUrl, path),
  post: (path, body) =>
    request(baseUrl, path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  patch: (path, body) =>
    request(baseUrl, path, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  put: (path, body) =>
    request(baseUrl, path, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  del: (path) =>
    request(baseUrl, path, {
      method: "DELETE",
    }),
});
