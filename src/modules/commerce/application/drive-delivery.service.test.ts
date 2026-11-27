import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  makeDriveDeliveryService,
  type DriveAccessGranter,
  type DriveGrantRecord,
  type DriveGrantRepository,
  type OrderDriveAsset,
} from './drive-delivery.service';

function makeFakeRepo(orders: Record<string, { orderId: string; userId: string; email: string; assets: OrderDriveAsset[] }>) {
  const store = new Map<string, DriveGrantRecord>();
  let seq = 1;
  const key = (userId: string, fileId: string) => `${userId}:${fileId}`;

  const repo: DriveGrantRepository = {
    async assetsForOrder(orderId) {
      return orders[orderId] ?? null;
    },
    async findByUserAndFile(userId, driveFileId) {
      return store.get(key(userId, driveFileId)) ?? null;
    },
    async upsertGrant(input) {
      const k = key(input.userId, input.driveFileId);
      const prev = store.get(k);
      const now = new Date();
      const rec: DriveGrantRecord = {
        id: prev?.id ?? `dg_${seq++}`,
        ...input,
        createdAt: prev?.createdAt ?? now,
        updatedAt: now,
      };
      store.set(k, rec);
      return rec;
    },
    async listRetryable(limit) {
      return [...store.values()]
        .filter((r) => (r.status === 'FAILED' || r.status === 'PENDING') && r.attempts < 5)
        .slice(0, limit);
    },
    async listForUser(userId) {
      return [...store.values()].filter((r) => r.userId === userId);
    },
    async listForOrder(orderId) {
      return [...store.values()].filter((r) => r.orderId === orderId);
    },
  };

  return { repo, store };
}

const assetA: OrderDriveAsset = {
  resourceType: 'SKILL',
  resourceId: 'sk_1',
  resourceTitle: 'Skill Prompt Engineering',
  driveFileId: 'file_aaaaaaaaaa1',
  driveUrl: 'https://drive.google.com/file/d/file_aaaaaaaaaa1/view',
  driveFileName: 'prompt-kit.zip',
};

const assetB: OrderDriveAsset = {
  resourceType: 'COURSE',
  resourceId: 'co_1',
  resourceTitle: 'AI Workflow Course',
  driveFileId: 'file_bbbbbbbbbb2',
  driveUrl: 'https://drive.google.com/file/d/file_bbbbbbbbbb2/view',
  driveFileName: null,
};

test('deliverForOrder cấp quyền thành công, khử trùng lặp fileId và idempotent khi đã GRANTED', async () => {
  const { repo } = makeFakeRepo({
    ord_1: { orderId: 'ord_1', userId: 'u_1', email: 'buyer@example.com', assets: [assetA, assetA, assetB] },
  });
  const calls: Array<{ fileId: string; email: string }> = [];
  const drive: DriveAccessGranter = {
    async grantReaderAccess(fileId, email) {
      calls.push({ fileId, email });
      return { ok: true, permissionId: `perm_${fileId}` };
    },
  };

  const svc = makeDriveDeliveryService({ repo, drive });
  const first = await svc.deliverForOrder('ord_1');
  assert.equal(calls.length, 2);
  assert.deepEqual(first, [
    { title: assetA.resourceTitle, fileName: 'prompt-kit.zip', url: assetA.driveUrl, status: 'GRANTED' },
    { title: assetB.resourceTitle, fileName: null, url: assetB.driveUrl, status: 'GRANTED' },
  ]);

  const second = await svc.deliverForOrder('ord_1');
  assert.equal(calls.length, 2, 'không gọi lại Drive API khi đã GRANTED');
  assert.equal(second.length, 2);
  assert.equal((await svc.grantsForUser('u_1')).length, 2);
  assert.equal((await svc.grantsForOrder('ord_1')).length, 2);
});

test('deliverForOrder lưu SKIPPED khi chưa cấu hình Drive', async () => {
  const { repo } = makeFakeRepo({
    ord_2: { orderId: 'ord_2', userId: 'u_2', email: 'local@example.com', assets: [assetA] },
  });
  const drive: DriveAccessGranter = {
    async grantReaderAccess() {
      return { ok: false, skipped: true, error: 'not configured' };
    },
  };

  const svc = makeDriveDeliveryService({ repo, drive });
  const res = await svc.deliverForOrder('ord_2');
  assert.equal(res[0]?.status, 'SKIPPED');
  const [grant] = await svc.grantsForOrder('ord_2');
  assert.equal(grant?.status, 'SKIPPED');
  assert.equal(grant?.attempts, 1);
  assert.equal(grant?.error, 'not configured');
});

test('deliverForOrder lưu FAILED khi API lỗi và retryFailed cấp lại thành công', async () => {
  const { repo } = makeFakeRepo({
    ord_3: { orderId: 'ord_3', userId: 'u_3', email: 'retry@example.com', assets: [assetA] },
  });
  let shouldSucceed = false;
  const drive: DriveAccessGranter = {
    async grantReaderAccess() {
      if (!shouldSucceed) return { ok: false, error: '503 transient' };
      return { ok: true, permissionId: 'perm_ok' };
    },
  };

  const svc = makeDriveDeliveryService({ repo, drive });
  const initial = await svc.deliverForOrder('ord_3');
  assert.equal(initial[0]?.status, 'FAILED');

  const retry1 = await svc.retryFailed(10);
  assert.deepEqual(retry1, { retried: 1, granted: 0, failed: 1 });

  shouldSucceed = true;
  const retry2 = await svc.retryFailed(10);
  assert.deepEqual(retry2, { retried: 1, granted: 1, failed: 0 });

  const [grant] = await svc.grantsForUser('u_3');
  assert.equal(grant?.status, 'GRANTED');
  assert.equal(grant?.permissionId, 'perm_ok');
  assert.equal(grant?.attempts, 3);
  assert.equal(grant?.error, null);
  assert.ok(grant?.grantedAt instanceof Date);

  const retry3 = await svc.retryFailed(10);
  assert.deepEqual(retry3, { retried: 0, granted: 0, failed: 0 });
});
