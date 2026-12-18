import React, { useRef, useState } from 'react';
import { documentApi } from '../services/apiClient';

const MAX_BYTES = 20 * 1024 * 1024;
const ALLOWED_EXT_REGEX = /\.(txt|md|pdf|docx)$/i;

function validateUploadFile(file) {
  if (!file) return 'Choose a file to upload.';
  if (file.size === 0) return 'File is empty.';
  if (file.size > MAX_BYTES) return 'Maximum file size is 20 MB.';

  const supported =
    file.type.startsWith('text/') ||
    file.type === 'application/pdf' ||
    file.type.includes('wordprocessingml') ||
    ALLOWED_EXT_REGEX.test(file.name || '');

  return supported ? '' : 'Supported formats: TXT, MD, PDF, DOCX.';
}

function getFileBadge(filename = '') {
  const match = filename.match(/\.([a-z0-9]+)$/i);
  return match ? match[1].toUpperCase().slice(0, 4) : 'DOC';
}

export default function DocumentSidebar({
  documents,
  selectedDocId,
  onSelectDoc,
  onUploadSuccess,
  onAddManualDoc,
  onRemoveDoc,
  isTokenExpired,
}) {
  const fileInputRef = useRef(null);
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const [uploadSuccess, setUploadSuccess] = useState('');
  const [showManualForm, setShowManualForm] = useState(false);
  const [manualId, setManualId] = useState('');
  const [manualName, setManualName] = useState('');
  const [copiedDocId, setCopiedDocId] = useState('');

  async function processUpload(file) {
    if (!file) return;
    const validationError = validateUploadFile(file);
    if (validationError) {
      setUploadError(validationError);
      setUploadSuccess('');
      return;
    }
    if (isTokenExpired) {
      setUploadError('Your JWT token is expired. Please sign in again.');
      return;
    }

    setUploading(true);
    setUploadError('');
    setUploadSuccess('');
    try {
      const response = await documentApi.upload(file);
      onUploadSuccess(response);
      setUploadSuccess(`Indexed "${response.filename}" (${response.chunks} chunks).`);
    } catch (err) {
      setUploadError(err.message || 'Upload failed.');
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  }

  function handleDrop(event) {
    event.preventDefault();
    setDragging(false);
    processUpload(event.dataTransfer?.files?.[0]);
  }

  function handleAttachManual(event) {
    event.preventDefault();
    const id = manualId.trim();
    if (!id) return;
    onAddManualDoc({
      documentId: id,
      filename: manualName.trim() || `Document (${id.slice(0, 8)}...)`,
      chunks: null,
    });
    setManualId('');
    setManualName('');
    setShowManualForm(false);
  }

  async function copyId(event, docId) {
    event.stopPropagation();
    try {
      await navigator.clipboard.writeText(docId);
      setCopiedDocId(docId);
      setTimeout(() => setCopiedDocId(''), 1500);
    } catch {
      // Clipboard may be blocked in non-HTTPS contexts
    }
  }

  return (
    <aside className="sidebar">
      <div className="panel-section">
        <div className="section-heading">
          <h2>Upload Document</h2>
          <span className="pill-tag">Max 20 MB</span>
        </div>

        <div
          className={`dropzone ${dragging ? 'dragging' : ''} ${uploading ? 'disabled' : ''}`}
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={handleDrop}
          onClick={() => !uploading && fileInputRef.current?.click()}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if ((e.key === 'Enter' || e.key === ' ') && !uploading) {
              fileInputRef.current?.click();
            }
          }}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".txt,.md,.pdf,.docx,text/*,application/pdf"
            hidden
            onChange={(e) => processUpload(e.target.files?.[0])}
          />
          <div className="dropzone-icon" aria-hidden="true">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
              <polyline points="17 8 12 3 7 8" />
              <line x1="12" y1="3" x2="12" y2="15" />
            </svg>
          </div>
          <div className="dropzone-title">
            {uploading ? 'Indexing document...' : 'Drop a file or click to upload'}
          </div>
          <div className="dropzone-hint">TXT &bull; MD &bull; PDF &bull; DOCX</div>
        </div>

        {uploadError && <div className="alert error small">{uploadError}</div>}
        {uploadSuccess && <div className="alert success small">{uploadSuccess}</div>}
      </div>

      <div className="panel-section grow">
        <div className="section-heading">
          <h2>Documents</h2>
          <span className="count-badge">{documents.length}</span>
        </div>

        {documents.length === 0 ? (
          <div className="empty-state">
            No documents yet. Upload a file above to start chatting.
          </div>
        ) : (
          <ul className="doc-list">
            {documents.map((doc) => {
              const active = doc.documentId === selectedDocId;
              return (
                <li
                  key={doc.documentId}
                  className={`doc-item ${active ? 'active' : ''}`}
                  onClick={() => onSelectDoc(doc.documentId)}
                >
                  <span className="file-ext-badge">{getFileBadge(doc.filename)}</span>
                  <div className="doc-item-main">
                    <div className="doc-name" title={doc.filename}>
                      {doc.filename}
                    </div>
                    <div className="doc-meta">
                      <span className="mono">{doc.documentId.slice(0, 8)}...</span>
                      {doc.chunks !== null && <span>&bull; {doc.chunks} chunks</span>}
                    </div>
                  </div>
                  <div className="doc-item-actions">
                    <button
                      type="button"
                      className="icon-btn"
                      title="Copy Document ID"
                      onClick={(e) => copyId(e, doc.documentId)}
                    >
                      {copiedDocId === doc.documentId ? 'Copied' : 'ID'}
                    </button>
                    <button
                      type="button"
                      className="icon-btn danger"
                      title="Remove from list"
                      onClick={(e) => {
                        e.stopPropagation();
                        onRemoveDoc(doc.documentId);
                      }}
                    >
                      &times;
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <div className="panel-section">
        <button
          type="button"
          className="ghost-btn small full-width-btn"
          onClick={() => setShowManualForm((prev) => !prev)}
        >
          {showManualForm ? 'Hide Attach ID Form' : '+ Attach Existing Document ID'}
        </button>

        {showManualForm && (
          <form className="manual-doc-form" onSubmit={handleAttachManual}>
            <input
              type="text"
              value={manualId}
              onChange={(e) => setManualId(e.target.value)}
              placeholder="Paste documentId UUID"
            />
            <input
              type="text"
              value={manualName}
              onChange={(e) => setManualName(e.target.value)}
              placeholder="Display name (optional)"
            />
            <button type="submit" className="secondary-btn small" disabled={!manualId.trim()}>
              Attach Document
            </button>
          </form>
        )}
      </div>
    </aside>
  );
}
