'use client';

import { useRef, useState } from 'react';
import { CheckCircle2, CloudUpload, ExternalLink, Loader2 } from 'lucide-react';

interface DriveUploadFieldProps {
  defaultUrl?: string | null;
  defaultFileId?: string | null;
  defaultFileName?: string | null;
}

export function DriveUploadField({ defaultUrl, defaultFileId, defaultFileName }: DriveUploadFieldProps) {
  const [driveUrl, setDriveUrl] = useState(defaultUrl ?? '');
  const [driveFileId, setDriveFileId] = useState(defaultFileId ?? '');
  const [driveFileName, setDriveFileName] = useState(defaultFileName ?? '');
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [uploadedOk, setUploadedOk] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  async function handleUpload() {
    const file = fileInputRef.current?.files?.[0];
    if (!file) {
      setError('Vui lòng chọn một tệp trước khi tải lên.');
      return;
    }
    setUploading(true);
    setError(null);
    setUploadedOk(false);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await fetch('/api/admin/drive/upload', { method: 'POST', body: fd });
      const data = (await res.json().catch(() => ({}))) as { fileId?: string; name?: string; url?: string; error?: string };
      if (!res.ok) {
        setError(data.error || `Tải lên thất bại (${res.status}).`);
        return;
      }
      setDriveUrl(data.url ?? '');
      setDriveFileId(data.fileId ?? '');
      setDriveFileName(data.name ?? file.name);
      setUploadedOk(true);
      if (fileInputRef.current) fileInputRef.current.value = '';
    } catch {
      setError('Không thể kết nối máy chủ để tải tệp lên.');
    } finally {
      setUploading(false);
    }
  }

  return (
    <fieldset className="glass space-y-4 p-5">
      <legend className="px-2 text-sm font-bold text-cyan">
        File tải về / Google Drive (tự động cấp quyền khi khách thanh toán)
      </legend>

      <input type="hidden" name="driveFileId" value={driveFileId} />

      <div className="flex flex-wrap items-center gap-3 rounded-lg border border-white/10 bg-white/[0.02] p-3">
        <input
          ref={fileInputRef}
          type="file"
          disabled={uploading}
          className="text-xs text-mute file:mr-3 file:rounded-md file:border file:border-white/15 file:bg-white/5 file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-ink hover:file:bg-white/10"
        />
        <button
          type="button"
          onClick={handleUpload}
          disabled={uploading}
          className="btn btn-ghost !min-h-9 gap-1.5 text-xs"
        >
          {uploading ? <Loader2 size={14} className="animate-spin" /> : <CloudUpload size={14} />}
          {uploading ? 'Đang tải lên Drive...' : 'Tải lên Google Drive'}
        </button>
        <span className="text-xs text-mute">Tối đa 50MB · hoặc dán trực tiếp link / File ID bên dưới.</span>
      </div>

      {error && (
        <p role="alert" className="rounded-lg border border-danger/40 bg-danger/10 p-3 text-xs text-danger">
          {error}
        </p>
      )}
      {uploadedOk && (
        <p className="flex items-center gap-1.5 rounded-lg border border-ok/30 bg-ok/10 p-3 text-xs text-ok">
          <CheckCircle2 size={14} /> Đã tải tệp lên Google Drive và điền sẵn thông tin. Hãy bấm Lưu để áp dụng.
        </p>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block text-xs text-mute">
          Link hoặc File ID Google Drive
          <input
            name="driveUrl"
            value={driveUrl}
            onChange={(e) => {
              setDriveUrl(e.target.value);
              setDriveFileId('');
              setUploadedOk(false);
            }}
            placeholder="https://drive.google.com/file/d/.../view hoặc File ID"
            className="input mt-1 font-mono text-sm"
          />
        </label>
        <label className="block text-xs text-mute">
          Tên file hiển thị
          <input
            name="driveFileName"
            value={driveFileName}
            onChange={(e) => setDriveFileName(e.target.value)}
            placeholder="vd: bo-tai-lieu-wyskil.zip"
            className="input mt-1 text-sm"
          />
        </label>
      </div>

      {(driveFileId || driveUrl) && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-mute">
          <span>
            {driveFileId ? <>File ID: <code className="font-mono text-ink">{driveFileId}</code></> : 'File ID sẽ tự tách từ link khi lưu.'}
          </span>
          {driveUrl.startsWith('http') && (
            <a href={driveUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-cyan hover:underline">
              Mở trên Drive <ExternalLink size={12} />
            </a>
          )}
        </div>
      )}
    </fieldset>
  );
}
