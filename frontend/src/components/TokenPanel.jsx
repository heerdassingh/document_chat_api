import React, { useState } from 'react';
import {
  decodeJwtHeader,
  decodeJwtPayload,
  formatDuration,
  formatEpoch,
  setManualToken,
} from '../services/tokenService';

function getTokenStatus(isExpired, remainingSeconds) {
  if (isExpired) return { label: 'Expired', className: 'status-expired' };
  if (remainingSeconds !== null && remainingSeconds < 120) {
    return { label: 'Expiring Soon', className: 'status-warn' };
  }
  return { label: 'Active', className: 'status-ok' };
}

export default function TokenPanel({
  session,
  remainingSeconds,
  isExpired,
  onSignOut,
  onSessionUpdate,
}) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [customToken, setCustomToken] = useState('');
  const [tokenError, setTokenError] = useState('');

  const header = decodeJwtHeader(session?.token);
  const payload = decodeJwtPayload(session?.token);
  const status = getTokenStatus(isExpired, remainingSeconds);
  const initial = (session?.username?.[0] || 'U').toUpperCase();

  async function handleCopyToken() {
    if (!session?.token) return;
    try {
      await navigator.clipboard.writeText(session.token);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setTokenError('Clipboard copy failed.');
    }
  }

  function handleApplyManualToken(event) {
    event.preventDefault();
    setTokenError('');
    if (!customToken.trim()) {
      setTokenError('Paste a JWT token first.');
      return;
    }
    const updated = setManualToken(customToken);
    if (updated) {
      onSessionUpdate(updated);
      setCustomToken('');
    }
  }

  return (
    <div className="token-wrapper">
      <header className="topbar">
        <div className="topbar-left">
          <div className="brand-badge small" aria-hidden="true">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
              <polyline points="14 2 14 8 20 8" />
            </svg>
          </div>
          <div>
            <div className="topbar-title">Document Chat</div>
            <div className="topbar-subtitle">JWT RAG Workspace</div>
          </div>
        </div>

        <div className="topbar-actions">
          <div className="user-chip" title="Signed-in account">
            <span className="user-avatar">{initial}</span>
            <span>{session?.username}</span>
          </div>

          <div className={`token-pill ${status.className}`} title="JWT expiration countdown">
            <span className="dot" />
            <span>{status.label}</span>
            <span className="mono">
              {remainingSeconds !== null ? formatDuration(remainingSeconds) : 'N/A'}
            </span>
          </div>

          <button
            type="button"
            className={`secondary-btn small ${open ? 'active' : ''}`}
            onClick={() => setOpen((prev) => !prev)}
          >
            {open ? 'Hide Token' : 'Token Service'}
          </button>

          <button type="button" className="ghost-btn small" onClick={onSignOut}>
            Sign Out
          </button>
        </div>
      </header>

      {open && (
        <section className="token-drawer" aria-label="JWT Token Inspector">
          <div className="token-drawer-grid">
            <div className="token-card">
              <div className="token-card-header">
                <h3>Bearer Token</h3>
                <button type="button" className="secondary-btn small" onClick={handleCopyToken}>
                  {copied ? 'Copied!' : 'Copy JWT'}
                </button>
              </div>
              <pre className="token-raw">{session?.token}</pre>
              <div className="token-meta-grid">
                <div>
                  <span className="meta-label">Token Type</span>
                  <span className="meta-value">{session?.tokenType || 'Bearer'}</span>
                </div>
                <div>
                  <span className="meta-label">Subject (sub)</span>
                  <span className="meta-value">{payload?.sub || session?.username || 'N/A'}</span>
                </div>
                <div>
                  <span className="meta-label">Issued At (iat)</span>
                  <span className="meta-value">{formatEpoch(session?.issuedAt)}</span>
                </div>
                <div>
                  <span className="meta-label">Expires At (exp)</span>
                  <span className="meta-value">{formatEpoch(session?.expiresAt)}</span>
                </div>
              </div>
            </div>

            <div className="token-card">
              <h3>Decoded Claims &amp; Token Override</h3>
              <div className="claims-box">
                <div>
                  <span className="meta-label">Header</span>
                  <pre className="claims-json">{JSON.stringify(header || {}, null, 2)}</pre>
                </div>
                <div>
                  <span className="meta-label">Payload</span>
                  <pre className="claims-json">{JSON.stringify(payload || {}, null, 2)}</pre>
                </div>
              </div>

              <form className="manual-token-form" onSubmit={handleApplyManualToken}>
                <input
                  type="text"
                  value={customToken}
                  onChange={(e) => setCustomToken(e.target.value)}
                  placeholder="Paste another Bearer JWT to switch or test..."
                />
                <button type="submit" className="secondary-btn small">
                  Apply
                </button>
              </form>
              {tokenError && <div className="alert error small">{tokenError}</div>}
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
