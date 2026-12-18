import React, { useEffect, useState } from 'react';
import AuthView from './components/AuthView';
import ChatPanel from './components/ChatPanel';
import DocumentSidebar from './components/DocumentSidebar';
import TokenPanel from './components/TokenPanel';
import { authApi } from './services/apiClient';
import {
  clearChatMessages,
  getChatMessages,
  getUserDocuments,
  removeUserDocument,
  saveChatMessages,
  saveUserDocument,
} from './services/documentHistoryService';
import {
  getRemainingSeconds,
  getSession,
  isTokenExpired,
} from './services/tokenService';

export default function App() {
  const [session, setSession] = useState(() => getSession());
  const [remainingSeconds, setRemainingSeconds] = useState(() =>
    getRemainingSeconds(getSession())
  );
  const [documents, setDocuments] = useState([]);
  const [selectedDocId, setSelectedDocId] = useState('');
  const [messages, setMessages] = useState([]);
  const [authNotice, setAuthNotice] = useState('');

  useEffect(() => {
    if (!session) {
      setRemainingSeconds(null);
      setDocuments([]);
      setSelectedDocId('');
      setMessages([]);
      return;
    }

    setRemainingSeconds(getRemainingSeconds(session));
    const userDocs = getUserDocuments(session.username);
    setDocuments(userDocs);
    setSelectedDocId((prev) =>
      userDocs.some((doc) => doc.documentId === prev)
        ? prev
        : userDocs[0]?.documentId || ''
    );
  }, [session]);

  useEffect(() => {
    if (!session?.expiresAt) return undefined;
    const timer = setInterval(() => {
      setRemainingSeconds(getRemainingSeconds(session));
    }, 1000);
    return () => clearInterval(timer);
  }, [session]);

  useEffect(() => {
    if (!session?.username || !selectedDocId) {
      setMessages([]);
      return;
    }
    setMessages(getChatMessages(session.username, selectedDocId));
  }, [session?.username, selectedDocId]);

  function handleAuthSuccess(newSession) {
    setAuthNotice('');
    setSession(newSession);
  }

  function handleSignOut(notice = '') {
    authApi.signout();
    setSession(null);
    setAuthNotice(typeof notice === 'string' ? notice : '');
  }

  function handleUploadSuccess(uploadResponse) {
    if (!session?.username) return;
    const updated = saveUserDocument(session.username, uploadResponse);
    setDocuments(updated);
    setSelectedDocId(uploadResponse.documentId);
  }

  function handleAddManualDoc(doc) {
    if (!session?.username) return;
    const updated = saveUserDocument(session.username, doc);
    setDocuments(updated);
    setSelectedDocId(doc.documentId);
  }

  function handleRemoveDoc(documentId) {
    if (!session?.username) return;
    const updated = removeUserDocument(session.username, documentId);
    setDocuments(updated);
    if (selectedDocId === documentId) {
      setSelectedDocId(updated[0]?.documentId || '');
    }
  }

  function handleAppendMessage(message) {
    if (!session?.username || !selectedDocId) return;
    setMessages((prev) => {
      const next = [...prev, message];
      saveChatMessages(session.username, selectedDocId, next);
      return next;
    });
  }

  function handleClearChat() {
    if (!session?.username || !selectedDocId) return;
    clearChatMessages(session.username, selectedDocId);
    setMessages([]);
  }

  if (!session) {
    return <AuthView onAuthSuccess={handleAuthSuccess} initialNotice={authNotice} />;
  }

  const expired = isTokenExpired(session);
  const selectedDoc = documents.find((doc) => doc.documentId === selectedDocId) || null;

  return (
    <div className="app-shell">
      <TokenPanel
        session={session}
        remainingSeconds={remainingSeconds}
        isExpired={expired}
        onSignOut={() => handleSignOut('')}
        onSessionUpdate={(updated) => setSession(updated)}
      />

      {expired && (
        <div className="expired-banner">
          <span>Your JWT token has expired. Sign in again to issue a fresh Bearer token.</span>
          <button
            type="button"
            className="primary-btn small"
            onClick={() => handleSignOut('Session expired. Please sign in again.')}
          >
            Re-authenticate
          </button>
        </div>
      )}

      <div className="workspace-grid">
        <DocumentSidebar
          documents={documents}
          selectedDocId={selectedDocId}
          onSelectDoc={setSelectedDocId}
          onUploadSuccess={handleUploadSuccess}
          onAddManualDoc={handleAddManualDoc}
          onRemoveDoc={handleRemoveDoc}
          isTokenExpired={expired}
        />

        <ChatPanel
          selectedDoc={selectedDoc}
          messages={messages}
          onAppendMessage={handleAppendMessage}
          onClearChat={handleClearChat}
          isTokenExpired={expired}
        />
      </div>
    </div>
  );
}
