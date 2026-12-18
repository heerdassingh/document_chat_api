import React, { useEffect, useRef, useState } from 'react';
import { documentApi } from '../services/apiClient';

const SAMPLE_PROMPTS = [
  'What is this document about?',
  'Summarize the key points in bullet form.',
  'Are there any deadlines, numbers, or requirements mentioned?',
];

export default function ChatPanel({
  selectedDoc,
  messages,
  onAppendMessage,
  onClearChat,
  isTokenExpired,
}) {
  const [question, setQuestion] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [copiedId, setCopiedId] = useState(false);
  const [copiedMsgId, setCopiedMsgId] = useState('');
  const endRef = useRef(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending]);

  useEffect(() => {
    setError('');
  }, [selectedDoc?.documentId]);

  async function sendQuestion(textToSend) {
    const trimmed = textToSend.trim();
    if (!trimmed || !selectedDoc?.documentId || sending) return;
    if (isTokenExpired) {
      setError('Your JWT token has expired. Please sign out and sign in again.');
      return;
    }

    const userMsg = {
      id: `${Date.now()}-user`,
      role: 'user',
      text: trimmed,
      timestamp: new Date().toISOString(),
    };

    onAppendMessage(userMsg);
    setQuestion('');
    setError('');
    setSending(true);

    try {
      const response = await documentApi.chat({
        documentId: selectedDoc.documentId,
        question: trimmed,
      });
      onAppendMessage({
        id: `${Date.now()}-assistant`,
        role: 'assistant',
        text: response.answer,
        timestamp: new Date().toISOString(),
      });
    } catch (err) {
      setError(err.message || 'Failed to get an answer.');
    } finally {
      setSending(false);
    }
  }

  function handleSubmit(event) {
    event.preventDefault();
    sendQuestion(question);
  }

  function handleKeyDown(event) {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      sendQuestion(question);
    }
  }

  async function handleCopyDocId() {
    if (!selectedDoc?.documentId) return;
    try {
      await navigator.clipboard.writeText(selectedDoc.documentId);
      setCopiedId(true);
      setTimeout(() => setCopiedId(false), 1500);
    } catch {
      // ignore
    }
  }

  async function handleCopyAnswer(msg) {
    try {
      await navigator.clipboard.writeText(msg.text);
      setCopiedMsgId(msg.id);
      setTimeout(() => setCopiedMsgId(''), 1500);
    } catch {
      // ignore
    }
  }

  if (!selectedDoc) {
    return (
      <main className="chat-main empty">
        <div className="empty-chat-card">
          <div className="empty-chat-icon" aria-hidden="true">
            <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
              <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
            </svg>
          </div>
          <h2>Ready to Chat with Your Documents</h2>
          <p className="muted">
            Upload a TXT, MD, PDF, or DOCX file on the left—or attach an existing Document ID—to
            ask questions grounded in its contents.
          </p>
          <div className="endpoint-summary">
            <code>POST /api/documents/upload</code>
            <code>POST /api/documents/chat</code>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="chat-main">
      <div className="chat-header">
        <div className="chat-header-title">
          <h2>{selectedDoc.filename}</h2>
          <button
            type="button"
            className="doc-id-pill"
            onClick={handleCopyDocId}
            title="Click to copy full Document ID"
          >
            <span className="mono">{selectedDoc.documentId}</span>
            <span className="copy-hint">{copiedId ? 'Copied!' : 'Copy'}</span>
          </button>
        </div>
        <div className="chat-header-actions">
          {messages.length > 0 && (
            <button type="button" className="ghost-btn small" onClick={onClearChat}>
              Clear Chat
            </button>
          )}
        </div>
      </div>

      <div className="chat-messages">
        {messages.length === 0 ? (
          <div className="chat-welcome">
            <div className="welcome-badge">Ask a question</div>
            <p className="muted">
              Answers are grounded in <strong>{selectedDoc.filename}</strong>. Try a prompt below
              or write your own question.
            </p>
            <div className="prompt-chips">
              {SAMPLE_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  className="chip-btn"
                  onClick={() => sendQuestion(prompt)}
                  disabled={sending}
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((msg) => (
            <div key={msg.id} className={`message-row ${msg.role}`}>
              <div className={`message-bubble ${msg.role}`}>
                <div className="message-role">
                  <span className="role-label">
                    {msg.role === 'user' ? 'You' : 'Document Assistant'}
                  </span>
                  <div className="message-actions">
                    <span className="message-time">
                      {new Date(msg.timestamp).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                    {msg.role === 'assistant' && (
                      <button
                        type="button"
                        className="copy-msg-btn"
                        onClick={() => handleCopyAnswer(msg)}
                      >
                        {copiedMsgId === msg.id ? 'Copied' : 'Copy'}
                      </button>
                    )}
                  </div>
                </div>
                <div className="message-text">{msg.text}</div>
              </div>
            </div>
          ))
        )}

        {sending && (
          <div className="message-row assistant">
            <div className="message-bubble assistant typing">
              <div className="message-role">
                <span className="role-label">Document Assistant</span>
              </div>
              <div className="typing-dots" aria-label="Searching document chunks">
                <span />
                <span />
                <span />
              </div>
            </div>
          </div>
        )}
        <div ref={endRef} />
      </div>

      {error && (
        <div className="chat-error-bar">
          <div className="alert error small" role="alert">{error}</div>
        </div>
      )}

      <form className="chat-composer" onSubmit={handleSubmit}>
        <textarea
          rows={2}
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Ask anything about this document... (Enter to send, Shift+Enter for new line)"
          disabled={sending}
        />
        <button
          type="submit"
          className="primary-btn send-btn"
          disabled={sending || !question.trim()}
        >
          {sending ? 'Thinking...' : 'Ask'}
        </button>
      </form>
    </main>
  );
}
