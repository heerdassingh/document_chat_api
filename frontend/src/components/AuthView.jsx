import React, { useState } from 'react';
import { authApi } from '../services/apiClient';

function validateCredentials(username, password) {
  const trimmed = username.trim();
  if (!trimmed) return 'Username is required.';
  if (trimmed.length > 80) return 'Username must be at most 80 characters.';
  if (!password) return 'Password is required.';
  if (password.length < 8) return 'Password must be at least 8 characters.';
  if (password.length > 128) return 'Password must be at most 128 characters.';
  return '';
}

export default function AuthView({ onAuthSuccess, initialNotice = '' }) {
  const [mode, setMode] = useState('signin');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(initialNotice);

  const isSignup = mode === 'signup';

  function handleModeChange(nextMode) {
    setMode(nextMode);
    setError('');
  }

  async function handleSubmit(event) {
    event.preventDefault();
    const validationError = validateCredentials(username, password);
    if (validationError) {
      setError(validationError);
      return;
    }

    setLoading(true);
    setError('');
    try {
      const action = isSignup ? authApi.signup : authApi.signin;
      const { session } = await action({ username, password });
      onAuthSuccess(session);
    } catch (err) {
      setError(err.message || 'Authentication failed.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="auth-shell">
      <div className="auth-card">
        <div className="brand-header">
          <div className="brand-badge" aria-hidden="true">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
              <polyline points="14 2 14 8 20 8" />
              <line x1="8" y1="13" x2="16" y2="13" />
              <line x1="8" y1="17" x2="13" y2="17" />
            </svg>
          </div>
          <div>
            <h1>Document Chat</h1>
            <p className="muted">Upload files and ask grounded questions with JWT security.</p>
          </div>
        </div>

        <div className="feature-pills">
          <span>JWT Bearer Auth</span>
          <span>TXT &bull; MD &bull; PDF &bull; DOCX</span>
          <span>RAG Q&amp;A</span>
        </div>

        <div className="tab-group" role="tablist" aria-label="Authentication mode">
          <button
            type="button"
            role="tab"
            aria-selected={!isSignup}
            className={`tab-btn ${!isSignup ? 'active' : ''}`}
            onClick={() => handleModeChange('signin')}
          >
            Sign In
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={isSignup}
            className={`tab-btn ${isSignup ? 'active' : ''}`}
            onClick={() => handleModeChange('signup')}
          >
            Sign Up
          </button>
        </div>

        <form className="auth-form" onSubmit={handleSubmit} noValidate>
          <label className="field">
            <span>Username</span>
            <input
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="e.g. alice"
              autoComplete="username"
              maxLength={80}
              disabled={loading}
            />
          </label>

          <label className="field">
            <div className="field-label-row">
              <span>Password</span>
              <span className="field-hint">8–128 characters</span>
            </div>
            <div className="password-row">
              <input
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                autoComplete={isSignup ? 'new-password' : 'current-password'}
                maxLength={128}
                disabled={loading}
              />
              <button
                type="button"
                className="ghost-btn small"
                onClick={() => setShowPassword((prev) => !prev)}
              >
                {showPassword ? 'Hide' : 'Show'}
              </button>
            </div>
          </label>

          {error && <div className="alert error" role="alert">{error}</div>}

          <button type="submit" className="primary-btn full" disabled={loading}>
            {loading
              ? isSignup
                ? 'Creating account...'
                : 'Signing in...'
              : isSignup
                ? 'Create Account & Continue'
                : 'Sign In & Continue'}
          </button>
        </form>

        <div className="auth-footer">
          <span className="muted">Target endpoint</span>
          <code>{isSignup ? 'POST /api/auth/signup' : 'POST /api/auth/signin'}</code>
        </div>
      </div>
    </div>
  );
}
