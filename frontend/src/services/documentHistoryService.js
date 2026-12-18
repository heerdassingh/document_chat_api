const DOCS_PREFIX = 'docchat.docs.';
const CHATS_PREFIX = 'docchat.chats.';

function safeRead(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

export function getUserDocuments(username) {
  if (!username) return [];
  return safeRead(`${DOCS_PREFIX}${username}`, []);
}

export function saveUserDocument(username, doc) {
  if (!username || !doc?.documentId) return [];
  const existing = getUserDocuments(username).filter((d) => d.documentId !== doc.documentId);
  const entry = {
    documentId: doc.documentId,
    filename: doc.filename || 'Untitled document',
    chunks: doc.chunks ?? null,
    uploadedAt: doc.uploadedAt || new Date().toISOString(),
  };
  const updated = [entry, ...existing];
  localStorage.setItem(`${DOCS_PREFIX}${username}`, JSON.stringify(updated));
  return updated;
}

export function removeUserDocument(username, documentId) {
  if (!username || !documentId) return [];
  const updated = getUserDocuments(username).filter((d) => d.documentId !== documentId);
  localStorage.setItem(`${DOCS_PREFIX}${username}`, JSON.stringify(updated));
  return updated;
}

export function getChatMessages(username, documentId) {
  if (!username || !documentId) return [];
  return safeRead(`${CHATS_PREFIX}${username}.${documentId}`, []);
}

export function saveChatMessages(username, documentId, messages) {
  if (!username || !documentId) return;
  localStorage.setItem(`${CHATS_PREFIX}${username}.${documentId}`, JSON.stringify(messages));
}

export function clearChatMessages(username, documentId) {
  if (!username || !documentId) return;
  localStorage.removeItem(`${CHATS_PREFIX}${username}.${documentId}`);
}
