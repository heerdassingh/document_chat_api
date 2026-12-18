const SESSION_KEY = 'docchat.auth.session';

function decodeBase64Url(segment) {
  const normalized = segment.replace(/-/g, '+').replace(/_/g, '/');
  const padding = '='.repeat((4 - (normalized.length % 4)) % 4);
  const decoded = atob(normalized + padding);
  const bytes = Uint8Array.from(decoded, (ch) => ch.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

export function decodeJwtPayload(token) {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  try {
    return JSON.parse(decodeBase64Url(parts[1]));
  } catch {
    return null;
  }
}

export function decodeJwtHeader(token) {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  try {
    return JSON.parse(decodeBase64Url(parts[0]));
  } catch {
    return null;
  }
}

export function saveSession(tokenResponse, fallbackUsername = '') {
  const token = tokenResponse?.token || '';
  const payload = decodeJwtPayload(token);
  const nowSec = Math.floor(Date.now() / 1000);
  const issuedAt = payload?.iat ?? nowSec;
  const expiresInSeconds = Number(tokenResponse?.expiresInSeconds || 0);
  const expiresAt = payload?.exp ?? (expiresInSeconds > 0 ? issuedAt + expiresInSeconds : null);

  const session = {
    token,
    tokenType: tokenResponse?.tokenType || 'Bearer',
    username: payload?.sub || fallbackUsername || 'user',
    issuedAt,
    expiresAt,
    expiresInSeconds: expiresAt ? Math.max(0, expiresAt - issuedAt) : expiresInSeconds,
    savedAt: Date.now(),
  };

  localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  return session;
}

export function setManualToken(rawToken) {
  const cleaned = (rawToken || '').replace(/^Bearer\s+/i, '').trim();
  if (!cleaned) {
    clearSession();
    return null;
  }
  const payload = decodeJwtPayload(cleaned);
  const nowSec = Math.floor(Date.now() / 1000);
  const issuedAt = payload?.iat ?? nowSec;
  const expiresAt = payload?.exp ?? null;

  const session = {
    token: cleaned,
    tokenType: 'Bearer',
    username: payload?.sub || 'custom-token',
    issuedAt,
    expiresAt,
    expiresInSeconds: expiresAt ? Math.max(0, expiresAt - issuedAt) : 0,
    savedAt: Date.now(),
  };

  localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  return session;
}

export function getSession() {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed?.token ? parsed : null;
  } catch {
    return null;
  }
}

export function getToken() {
  return getSession()?.token || null;
}

export function getAuthHeader() {
  const session = getSession();
  if (!session?.token) return null;
  const type = session.tokenType || 'Bearer';
  return `${type} ${session.token}`;
}

export function getRemainingSeconds(session = getSession()) {
  if (!session?.expiresAt) return null;
  const nowSec = Math.floor(Date.now() / 1000);
  return Math.max(0, session.expiresAt - nowSec);
}

export function isTokenExpired(session = getSession()) {
  const remaining = getRemainingSeconds(session);
  return remaining !== null && remaining <= 0;
}

export function isAuthenticated() {
  const session = getSession();
  return Boolean(session?.token) && !isTokenExpired(session);
}

export function clearSession() {
  localStorage.removeItem(SESSION_KEY);
}

export function formatDuration(totalSeconds) {
  if (totalSeconds === null || totalSeconds === undefined) return 'Unknown';
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(clamped / 3600);
  const mins = Math.floor((clamped % 3600) / 60);
  const secs = clamped % 60;
  if (hours > 0) {
    return `${hours}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatEpoch(epochSeconds) {
  if (!epochSeconds) return 'N/A';
  return new Date(epochSeconds * 1000).toLocaleString();
}
