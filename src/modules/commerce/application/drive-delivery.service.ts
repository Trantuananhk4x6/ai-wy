import type { GrantType } from '../domain/order';

export type DriveGrantStatus = 'PENDING' | 'GRANTED' | 'FAILED' | 'SKIPPED';

export interface DriveGrantRecord {
  id: string;
  orderId: string | null;
  userId: string;
  email: string;
  resourceType: GrantType;
  resourceId: string;
  resourceTitle: string;
  driveFileId: string;
  driveUrl: string;
  driveFileName: string | null;
  permissionId: string | null;
  status: DriveGrantStatus;
  error: string | null;
  attempts: number;
  grantedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface DeliveredDriveLink {
  title: string;
  fileName: string | null;
  url: string;
  status: DriveGrantStatus;
}

export interface OrderDriveAsset {
  resourceType: GrantType;
  resourceId: string;
  resourceTitle: string;
  driveFileId: string;
  driveUrl: string;
  driveFileName: string | null;
}

export interface DriveGrantUpsertInput {
  orderId: string | null;
  userId: string;
  email: string;
  resourceType: GrantType;
  resourceId: string;
  resourceTitle: string;
  driveFileId: string;
  driveUrl: string;
  driveFileName: string | null;
  permissionId: string | null;
  status: DriveGrantStatus;
  error: string | null;
  attempts: number;
  grantedAt: Date | null;
}

export interface DriveGrantRepository {
  assetsForOrder(orderId: string): Promise<{ orderId: string; userId: string; email: string; assets: OrderDriveAsset[] } | null>;
  findByUserAndFile(userId: string, driveFileId: string): Promise<DriveGrantRecord | null>;
  upsertGrant(input: DriveGrantUpsertInput): Promise<DriveGrantRecord>;
  listRetryable(limit: number): Promise<DriveGrantRecord[]>;
  listForUser(userId: string): Promise<DriveGrantRecord[]>;
  listForOrder(orderId: string): Promise<DriveGrantRecord[]>;
}

export type DriveGrantAttemptResult =
  | { ok: true; permissionId: string }
  | { ok: false; skipped?: boolean; error: string };

export interface DriveAccessGranter {
  grantReaderAccess(fileId: string, email: string): Promise<DriveGrantAttemptResult>;
}

export function makeDriveDeliveryService({ repo, drive }: { repo: DriveGrantRepository; drive: DriveAccessGranter }) {
  return {
    async deliverForOrder(orderId: string): Promise<DeliveredDriveLink[]> {
      const data = await repo.assetsForOrder(orderId);
      if (!data || data.assets.length === 0) return [];

      const uniqueAssets: OrderDriveAsset[] = [];
      const seen = new Set<string>();
      for (const asset of data.assets) {
        if (seen.has(asset.driveFileId)) continue;
        seen.add(asset.driveFileId);
        uniqueAssets.push(asset);
      }

      const delivered: DeliveredDriveLink[] = [];
      for (const asset of uniqueAssets) {
        const existing = await repo.findByUserAndFile(data.userId, asset.driveFileId);
        if (existing?.status === 'GRANTED') {
          delivered.push({
            title: asset.resourceTitle,
            fileName: asset.driveFileName,
            url: asset.driveUrl,
            status: 'GRANTED',
          });
          continue;
        }

        const res = await drive.grantReaderAccess(asset.driveFileId, data.email);
        const status: DriveGrantStatus = res.ok ? 'GRANTED' : res.skipped ? 'SKIPPED' : 'FAILED';
        await repo.upsertGrant({
          orderId: data.orderId,
          userId: data.userId,
          email: data.email,
          resourceType: asset.resourceType,
          resourceId: asset.resourceId,
          resourceTitle: asset.resourceTitle,
          driveFileId: asset.driveFileId,
          driveUrl: asset.driveUrl,
          driveFileName: asset.driveFileName,
          permissionId: res.ok ? res.permissionId : (existing?.permissionId ?? null),
          status,
          error: res.ok ? null : res.error,
          attempts: (existing?.attempts ?? 0) + 1,
          grantedAt: res.ok ? new Date() : null,
        });

        delivered.push({
          title: asset.resourceTitle,
          fileName: asset.driveFileName,
          url: asset.driveUrl,
          status,
        });
      }

      return delivered;
    },

    async retryFailed(limit = 50): Promise<{ retried: number; granted: number; failed: number }> {
      const rows = await repo.listRetryable(limit);
      let retried = 0;
      let granted = 0;
      let failed = 0;

      for (const row of rows) {
        retried++;
        const res = await drive.grantReaderAccess(row.driveFileId, row.email);
        const status: DriveGrantStatus = res.ok ? 'GRANTED' : res.skipped ? 'SKIPPED' : 'FAILED';
        await repo.upsertGrant({
          orderId: row.orderId,
          userId: row.userId,
          email: row.email,
          resourceType: row.resourceType,
          resourceId: row.resourceId,
          resourceTitle: row.resourceTitle,
          driveFileId: row.driveFileId,
          driveUrl: row.driveUrl,
          driveFileName: row.driveFileName,
          permissionId: res.ok ? res.permissionId : row.permissionId,
          status,
          error: res.ok ? null : res.error,
          attempts: row.attempts + 1,
          grantedAt: res.ok ? new Date() : null,
        });

        if (res.ok) granted++;
        else failed++;
      }

      return { retried, granted, failed };
    },

    grantsForUser(userId: string): Promise<DriveGrantRecord[]> {
      return repo.listForUser(userId);
    },

    grantsForOrder(orderId: string): Promise<DriveGrantRecord[]> {
      return repo.listForOrder(orderId);
    },
  };
}
