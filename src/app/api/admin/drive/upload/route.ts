import { NextResponse } from 'next/server';
import { requireRole } from '@/modules/identity';
import { googleDriveClient } from '@/shared/infrastructure/google-drive';

const MAX_BYTES = 50 * 1024 * 1024; // 50MB

export async function POST(req: Request) {
  await requireRole('ADMIN', 'EDITOR');

  if (!googleDriveClient.isConfigured()) {
    return NextResponse.json(
      { error: 'Chưa cấu hình Google Drive Service Account trong .env (GOOGLE_DRIVE_CLIENT_EMAIL & GOOGLE_DRIVE_PRIVATE_KEY). Bạn vẫn có thể dán link Google Drive trực tiếp.' },
      { status: 503 },
    );
  }

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return NextResponse.json({ error: 'Dữ liệu tải lên không hợp lệ.' }, { status: 400 });
  }

  const file = form.get('file');
  if (!(file instanceof File) || file.size === 0) {
    return NextResponse.json({ error: 'Vui lòng chọn một tệp hợp lệ.' }, { status: 400 });
  }
  if (file.size > MAX_BYTES) {
    return NextResponse.json({ error: 'Tệp vượt quá giới hạn 50MB.' }, { status: 400 });
  }

  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const uploaded = await googleDriveClient.uploadFile({
      name: file.name,
      mimeType: file.type || 'application/octet-stream',
      bytes,
    });
    return NextResponse.json({
      fileId: uploaded.fileId,
      name: uploaded.name,
      url: uploaded.webViewLink,
    });
  } catch (e) {
    const message = e instanceof Error ? e.message : 'Tải lên Google Drive thất bại.';
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
