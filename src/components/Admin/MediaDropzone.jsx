import React, { useId, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { uploadMediaFileToDb } from './mediaUpload';

function matchesKind(mimeType, kind) {
  if (!mimeType || kind === 'any') return true;
  if (kind === 'image') return mimeType.startsWith('image/');
  if (kind === 'pdf') return mimeType === 'application/pdf';
  if (kind === 'audio') return mimeType.startsWith('audio/');
  return true;
}

const MediaDropzone = ({
  label,
  value,
  onChange,
  token,
  kind = 'image',
  accept = 'image/*',
  assets = [],
  onUploaded,
}) => {
  const inputId = useId();
  const fileInputRef = useRef(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);

  const filteredAssets = assets.filter((a) => matchesKind(a.mimeType, kind));
  const isDbStored = typeof value === 'string' && value.startsWith('/api/media/');

  const handleFiles = async (fileList) => {
    const file = fileList?.[0];
    if (!file) return;

    setIsUploading(true);
    const toastId = toast.loading(`Uploading ${file.name} to Neon DB...`);
    try {
      const asset = await uploadMediaFileToDb(file, token);
      onChange(asset.url);
      if (onUploaded) onUploaded(asset);
      toast.success(`Stored "${asset.filename}" in Neon DB`, { id: toastId });
    } catch (err) {
      toast.error(err.message || 'Upload failed', { id: toastId });
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  return (
    <div className="admin-field">
      <label htmlFor={inputId}>
        {label}{' '}
        {isDbStored && (
          <span className="admin-pill admin-pill-live" style={{ marginLeft: '6px' }}>
            DB Stored
          </span>
        )}
      </label>

      <div
        className={`admin-dropzone ${isDragging ? 'dragging' : ''}`}
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragging(false);
          handleFiles(e.dataTransfer.files);
        }}
      >
        <div className="admin-dropzone-row">
          {kind === 'image' && (
            <div className="admin-dropzone-preview">
              {value ? <img src={value} alt={label} /> : <span>IMG</span>}
            </div>
          )}

          {kind === 'pdf' && (
            <div className="admin-dropzone-preview">
              <span>PDF</span>
            </div>
          )}

          {kind === 'audio' && (
            <div className="admin-dropzone-preview">
              <span>AUDIO</span>
            </div>
          )}

          <div className="admin-dropzone-body">
            <div className="admin-dropzone-prompt">
              <span>
                {isUploading
                  ? 'Uploading to Neon storage...'
                  : 'Drag & drop file here, or choose from device'}
              </span>
              <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept={accept}
                  style={{ display: 'none' }}
                  onChange={(e) => handleFiles(e.target.files)}
                />
                <button
                  type="button"
                  className="admin-btn admin-btn-sm"
                  disabled={isUploading}
                  onClick={() => fileInputRef.current?.click()}
                >
                  {isUploading ? 'Uploading...' : 'Upload File'}
                </button>
                {kind === 'pdf' && value && (
                  <a
                    href={value}
                    target="_blank"
                    rel="noreferrer"
                    className="admin-btn admin-btn-sm"
                  >
                    Open PDF
                  </a>
                )}
              </div>
            </div>

            {kind === 'audio' && value && (
              <audio
                controls
                src={value}
                style={{ width: '100%', height: '32px', marginTop: '2px' }}
              />
            )}

            <div className="admin-dropzone-urlrow">
              <input
                id={inputId}
                className="admin-input"
                style={{ flex: 1, minWidth: '180px' }}
                value={value || ''}
                onChange={(e) => onChange(e.target.value)}
                placeholder="Stored /api/media/... path or external URL"
              />
              {filteredAssets.length > 0 && (
                <select
                  className="admin-select"
                  style={{ width: 'auto', maxWidth: '200px' }}
                  value=""
                  onChange={(e) => {
                    if (e.target.value) onChange(e.target.value);
                  }}
                >
                  <option value="">Pick from Neon DB...</option>
                  {filteredAssets.map((asset) => (
                    <option key={asset.assetKey} value={asset.url}>
                      {asset.filename}
                    </option>
                  ))}
                </select>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default MediaDropzone;
