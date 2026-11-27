import { NextResponse } from 'next/server';
import { googleDriveClient } from '@/shared/infrastructure/google-drive';
import { logger } from '@/shared/lib/logger';
import { requireScope } from '../_guard';

export const dynamic = 'force-dynamic';

const MAX_BYTES = 20 * 1024 * 1024; // ảnh minh hoạ không cần to hơn thế

/**
 * Chỉ nhận ảnh. Token `media:write` là để AI thêm ảnh minh hoạ cho bài viết –
 * không phải cửa để đẩy tệp thực thi hay tài liệu bất kỳ lên Drive của công ty.
 */
const ALLOWED = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/svg+xml']);

/**
 * POST /api/v1/media – AI tải ảnh lên, nhận lại URL để nhúng vào bài.
 * Nhận `multipart/form-data` với trường `file`, hoặc JSON `{ name, mimeType, base64 }`.
 */
export async function POST(req: Request) {
  const ctx = await requireScope(req, 'media:write');
  if (ctx instanceof NextResponse) return ctx;

  if (!googleDriveClient.isConfigured()) {
    return NextResponse.json({ ok: false, error: 'drive_not_configured' }, { status: 503 });
  }

  let name = '';
  let mimeType = '';
  let bytes: Uint8Array;

  const contentType = req.headers.get('content-type') || '';
  try {
    if (contentType.includes('application/json')) {
      // Đường JSON cho agent không gửi được multipart
      const body = await req.json() as { name?: unknown; mimeType?: unknown; base64?: unknown };
      name = String(body.name ?? '').trim();
      mimeType = String(body.mimeType ?? '').trim();
      const b64 = String(body.base64 ?? '').replace(/^data:[^;]+;base64,/, '');
      if (!name || !mimeType || !b64) return NextResponse.json({ ok: false, error: 'missing_fields' }, { status: 400 });
      bytes = new Uint8Array(Buffer.from(b64, 'base64'));
    } else {
      const form = await req.formData();
      const file = form.get('file');
      if (!(file instanceof File) || file.size === 0) {
        return NextResponse.json({ ok: false, error: 'file_required' }, { status: 400 });
      }
      name = file.name;
      mimeType = file.type || 'application/octet-stream';
      bytes = new Uint8Array(await file.arrayBuffer());
    }
  } catch {
    return NextResponse.json({ ok: false, error: 'invalid_body' }, { status: 400 });
  }

  if (!ALLOWED.has(mimeType)) {
    return NextResponse.json({ ok: false, error: 'unsupported_type', allowed: [...ALLOWED] }, { status: 415 });
  }
  if (bytes.byteLength === 0 || bytes.byteLength > MAX_BYTES) {
    return NextResponse.json({ ok: false, error: 'file_too_large', maxBytes: MAX_BYTES }, { status: 413 });
  }

  try {
    const uploaded = await googleDriveClient.uploadFile({ name, mimeType, bytes });
    logger.info('api_v1_media_upload', { tokenId: ctx.tokenId, actor: ctx.actor.email, name, bytes: bytes.byteLength });
    return NextResponse.json({ ok: true, data: { fileId: uploaded.fileId, name: uploaded.name, url: uploaded.webViewLink } });
  } catch (e) {
    logger.error('api_v1_media_failed', { tokenId: ctx.tokenId, error: String(e) });
    return NextResponse.json({ ok: false, error: 'upload_failed' }, { status: 502 });
  }
}
