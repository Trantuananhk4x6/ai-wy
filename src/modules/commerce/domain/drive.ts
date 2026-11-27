import { DomainError } from '@/shared/lib/errors';

export interface DriveAssetInput {
  driveUrl?: string | null;
  driveFileId?: string | null;
  driveFileName?: string | null;
}

export interface NormalizedDriveAsset {
  driveFileId: string | null;
  driveUrl: string | null;
  driveFileName: string | null;
}

const RAW_ID_RE = /^[A-Za-z0-9_-]{10,120}$/;
const PATH_ID_RE = /\/(?:file\/d|folders|document\/d|spreadsheets\/d|presentation\/d)\/([A-Za-z0-9_-]{10,120})(?:[/?#]|$)/;

/** Trích xuất Google Drive file/folder ID từ ID thuần hoặc URL Google Drive/Docs */
export function parseDriveFileId(input: string | null | undefined): string | null {
  const raw = input?.trim();
  if (!raw) return null;
  if (RAW_ID_RE.test(raw)) return raw;

  const pathMatch = PATH_ID_RE.exec(raw);
  if (pathMatch?.[1] && RAW_ID_RE.test(pathMatch[1])) {
    return pathMatch[1];
  }

  try {
    const url = new URL(raw);
    const idParam = url.searchParams.get('id')?.trim();
    if (idParam && RAW_ID_RE.test(idParam)) {
      return idParam;
    }
  } catch {
    return null;
  }

  return null;
}

export function buildDriveUrl(fileId: string, customUrl?: string | null): string {
  const trimmed = customUrl?.trim();
  if (trimmed && trimmed.startsWith('https://')) {
    return trimmed;
  }
  return `https://drive.google.com/file/d/${fileId}/view`;
}

export function normalizeDriveAsset(input: DriveAssetInput): NormalizedDriveAsset {
  const rawUrl = input.driveUrl?.trim() || '';
  const rawId = input.driveFileId?.trim() || '';
  if (!rawUrl && !rawId) {
    return { driveFileId: null, driveUrl: null, driveFileName: null };
  }

  const driveFileId = parseDriveFileId(rawId || rawUrl);
  if (!driveFileId) {
    throw new DomainError('INVALID_DRIVE_LINK');
  }

  return {
    driveFileId,
    driveUrl: buildDriveUrl(driveFileId, rawUrl || null),
    driveFileName: input.driveFileName?.trim() || null,
  };
}
