import { importPKCS8, SignJWT } from 'jose';
import { env } from '@/shared/config/env';
import { logger } from '@/shared/lib/logger';

export type DriveGrantResult =
  | { ok: true; permissionId: string }
  | { ok: false; skipped?: boolean; error: string };

export interface DriveUploadInput {
  name: string;
  mimeType: string;
  bytes: Uint8Array;
  folderId?: string;
}

export interface DriveUploadResult {
  fileId: string;
  name: string;
  webViewLink: string;
}

export interface GoogleDriveClient {
  isConfigured(): boolean;
  grantReaderAccess(fileId: string, email: string): Promise<DriveGrantResult>;
  uploadFile(input: DriveUploadInput): Promise<DriveUploadResult>;
}

const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';

let cachedToken: { token: string; expiresAt: number } | null = null;

function normalizePrivateKey(raw: string): string {
  return raw.replace(/\\n/g, '\n').trim();
}

async function getAccessToken(): Promise<string> {
  if (cachedToken && cachedToken.expiresAt > Date.now() + 60_000) {
    return cachedToken.token;
  }
  const { GOOGLE_DRIVE_CLIENT_EMAIL: email, GOOGLE_DRIVE_PRIVATE_KEY: rawKey } = env();
  const key = await importPKCS8(normalizePrivateKey(rawKey), 'RS256');
  const now = Math.floor(Date.now() / 1000);
  const assertion = await new SignJWT({ scope: DRIVE_SCOPE })
    .setProtectedHeader({ alg: 'RS256', typ: 'JWT' })
    .setIssuer(email)
    .setSubject(email)
    .setAudience(TOKEN_URL)
    .setIssuedAt(now)
    .setExpirationTime(now + 3600)
    .sign(key);

  const res = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion,
    }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => '');
    throw new Error(`Google OAuth token failed (${res.status}): ${detail.slice(0, 200)}`);
  }
  const data = (await res.json()) as { access_token: string; expires_in?: number };
  cachedToken = { token: data.access_token, expiresAt: Date.now() + (data.expires_in ?? 3600) * 1000 };
  return data.access_token;
}

/**
 * Adapter Google Drive API v3 dùng Service Account (không cần SDK nặng, dùng sẵn `jose` + `fetch`).
 * Khi chưa cấu hình biến môi trường GOOGLE_DRIVE_* → trả về `skipped: true` để môi trường local vẫn chạy mượt.
 */
export const googleDriveClient: GoogleDriveClient = {
  isConfigured() {
    const e = env();
    return Boolean(e.GOOGLE_DRIVE_CLIENT_EMAIL.trim() && e.GOOGLE_DRIVE_PRIVATE_KEY.trim());
  },

  async grantReaderAccess(fileId, email) {
    if (!this.isConfigured()) {
      logger.info('drive_skipped_no_credentials', { fileId, email: email.replace(/(.{2}).*@/, '$1***@') });
      return { ok: false, skipped: true, error: 'Chưa cấu hình GOOGLE_DRIVE_CLIENT_EMAIL / GOOGLE_DRIVE_PRIVATE_KEY' };
    }
    try {
      const token = await getAccessToken();
      const url = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}/permissions?sendNotificationEmail=false&supportsAllDrives=true`;
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          type: 'user',
          role: 'reader',
          emailAddress: email,
        }),
        signal: AbortSignal.timeout(10_000),
      });
      if (!res.ok) {
        const detail = await res.text().catch(() => '');
        logger.warn('drive_grant_failed', { fileId, status: res.status, detail: detail.slice(0, 200) });
        return { ok: false, error: `Google Drive API (${res.status}): ${detail.slice(0, 180)}` };
      }
      const data = (await res.json()) as { id?: string };
      return { ok: true, permissionId: data.id ?? '' };
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      logger.warn('drive_grant_error', { fileId, error: msg });
      return { ok: false, error: msg.slice(0, 240) };
    }
  },

  async uploadFile(input) {
    if (!this.isConfigured()) {
      throw new Error('GOOGLE_DRIVE_NOT_CONFIGURED');
    }
    const token = await getAccessToken();
    const folderId = input.folderId?.trim() || env().GOOGLE_DRIVE_FOLDER_ID.trim();
    const metadata: Record<string, unknown> = {
      name: input.name,
      ...(folderId ? { parents: [folderId] } : {}),
    };
    const boundary = `wyskil_${Date.now().toString(36)}_${Math.random().toString(36).slice(2)}`;
    const encoder = new TextEncoder();
    const part1 = encoder.encode(
      `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metadata)}\r\n` +
      `--${boundary}\r\nContent-Type: ${input.mimeType || 'application/octet-stream'}\r\n\r\n`,
    );
    const part3 = encoder.encode(`\r\n--${boundary}--`);
    const body = new Uint8Array(part1.length + input.bytes.length + part3.length);
    body.set(part1, 0);
    body.set(input.bytes, part1.length);
    body.set(part3, part1.length + input.bytes.length);

    const url = 'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&supportsAllDrives=true&fields=id,name,webViewLink';
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': `multipart/related; boundary=${boundary}`,
      },
      body,
      signal: AbortSignal.timeout(60_000),
    });
    if (!res.ok) {
      const detail = await res.text().catch(() => '');
      throw new Error(`Google Drive upload failed (${res.status}): ${detail.slice(0, 200)}`);
    }
    const data = (await res.json()) as { id: string; name: string; webViewLink?: string };
    return {
      fileId: data.id,
      name: data.name || input.name,
      webViewLink: data.webViewLink || `https://drive.google.com/file/d/${data.id}/view`,
    };
  },
};
