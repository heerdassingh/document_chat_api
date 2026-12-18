import { clearSession, getAuthHeader, saveSession } from './tokenService';

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');

const STATUS_FALLBACK_MESSAGES = {
  400: 'Invalid request. Please check your input.',
  401: 'Invalid username or password.',
  403: 'Access denied. Your JWT token is missing, invalid, or expired.',
  404: 'No matching chunks found for this document ID and account.',
  409: 'Username already exists.',
  413: 'File exceeds the 20 MB maximum size limit.',
  415: 'Unsupported file format. Allowed: TXT, MD, PDF, DOCX.',
  503: 'Document AI / Qdrant service is unavailable. Ensure OPENAI_API_KEY is set and Qdrant is running.',
};

async function parseResponseBody(response) {
  const text = await response.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return { message: text };
  }
}

export class ApiError extends Error {
  constructor(message, status, details = null) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.details = details;
  }
}

async function request(path, options = {}, { requiresAuth = false } = {}) {
  const headers = new Headers(options.headers || {});
  if (requiresAuth) {
    const authHeader = getAuthHeader();
    if (!authHeader) {
      throw new ApiError('No active JWT token. Please sign in first.', 401);
    }
    headers.set('Authorization', authHeader);
  }

  let response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      ...options,
      headers,
    });
  } catch (networkErr) {
    throw new ApiError(
      'Unable to reach the backend API at http://localhost:8080. Make sure the Spring Boot server is running.',
      0,
      networkErr
    );
  }

  const data = await parseResponseBody(response);

  if (!response.ok) {
    const serverMessage = data?.message || data?.detail || data?.error;
    const message =
      (serverMessage && serverMessage !== response.statusText ? serverMessage : null) ||
      STATUS_FALLBACK_MESSAGES[response.status] ||
      `Request failed with HTTP ${response.status}`;

    throw new ApiError(message, response.status, data);
  }

  return data;
}

export const authApi = {
  async signup({ username, password }) {
    const trimmed = username.trim();
    const data = await request('/api/auth/signup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: trimmed, password }),
    });
    const session = saveSession(data, trimmed);
    return { data, session };
  },

  async signin({ username, password }) {
    const trimmed = username.trim();
    const data = await request('/api/auth/signin', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: trimmed, password }),
    });
    const session = saveSession(data, trimmed);
    return { data, session };
  },

  signout() {
    clearSession();
  },
};

export const documentApi = {
  upload(file) {
    const formData = new FormData();
    formData.append('file', file);
    return request(
      '/api/documents/upload',
      {
        method: 'POST',
        body: formData,
      },
      { requiresAuth: true }
    );
  },

  chat({ documentId, question }) {
    return request(
      '/api/documents/chat',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          documentId: documentId.trim(),
          question: question.trim(),
        }),
      },
      { requiresAuth: true }
    );
  },
};
