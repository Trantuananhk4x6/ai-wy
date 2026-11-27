import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DomainError } from '@/shared/lib/errors';
import { makeAuthService } from './auth.service';
import type { PasswordHasher, RateLimiter, SessionRepository, SessionTransport, TokenSigner, UserRecord, UserRepository } from './ports';

function makeTestService(initialUsers: UserRecord[] = []) {
  const store = new Map<string, UserRecord>(initialUsers.map((u) => [u.id, { ...u }]));

  const users: UserRepository = {
    async findById(id) { return store.get(id) ?? null; },
    async findByEmail(email) { return [...store.values()].find((u) => u.email === email) ?? null; },
    async create(input) {
      const u: UserRecord = { id: `u_${store.size + 1}`, email: input.email, name: input.name, role: 'MEMBER', passwordHash: input.passwordHash, profession: null };
      store.set(u.id, u);
      return u;
    },
    async recordConsents() {},
    async updateProfile(userId, data) {
      const u = store.get(userId);
      if (u) store.set(userId, { ...u, name: data.name, profession: data.profession });
    },
    async updatePassword(userId, passwordHash) {
      const u = store.get(userId);
      if (u) store.set(userId, { ...u, passwordHash });
    },
  };

  const sessions: SessionRepository = {
    async listActive() { return []; },
    async create(input) { return { id: 's_1', userId: input.userId, createdAt: new Date(), expiresAt: input.expiresAt }; },
    async delete() {},
    async findUserBySession() { return null; },
  };

  const hasher: PasswordHasher = {
    async hash(p) { return `hashed:${p}`; },
    async verify(p, hash) { return hash === `hashed:${p}`; },
  };

  const tokens: TokenSigner = {
    async sign(sessionId) { return `tok:${sessionId}`; },
    async verify() { return null; },
  };

  const transport: SessionTransport = {
    async read() { return null; },
    async write() {},
    async clear() {},
    async clientInfo() { return { userAgent: null, ip: null }; },
  };

  const limiter: RateLimiter = {
    isBlocked: () => false,
    hit: () => {},
    reset: () => {},
  };

  const service = makeAuthService({ users, sessions, hasher, tokens, transport, limiter, maxDevices: () => 3 });
  return { service, store };
}

test('updateProfile: trims name and profession, stores null for empty profession', async () => {
  const { service, store } = makeTestService([
    { id: 'u1', email: 'an@wyskil.vn', name: 'An', role: 'MEMBER', passwordHash: 'hashed:pass1234', profession: null },
  ]);

  await service.updateProfile('u1', { name: '  Nguyễn An  ', profession: '  Product Manager  ' });
  assert.equal(store.get('u1')?.name, 'Nguyễn An');
  assert.equal(store.get('u1')?.profession, 'Product Manager');

  await service.updateProfile('u1', { name: 'An', profession: '   ' });
  assert.equal(store.get('u1')?.profession, null);
});

test('updateProfile: rejects empty or overly long name', async () => {
  const { service } = makeTestService([
    { id: 'u1', email: 'an@wyskil.vn', name: 'An', role: 'MEMBER', passwordHash: 'hashed:pass1234', profession: null },
  ]);

  await assert.rejects(
    () => service.updateProfile('u1', { name: '   ' }),
    (err: unknown) => err instanceof DomainError && err.code === 'INVALID_NAME',
  );

  await assert.rejects(
    () => service.updateProfile('u1', { name: 'a'.repeat(101) }),
    (err: unknown) => err instanceof DomainError && err.code === 'INVALID_NAME',
  );
});

test('changePassword: updates hash when current password matches and new password is valid', async () => {
  const { service, store } = makeTestService([
    { id: 'u1', email: 'an@wyskil.vn', name: 'An', role: 'MEMBER', passwordHash: 'hashed:oldpass1', profession: null },
  ]);

  await service.changePassword('u1', 'oldpass1', 'newpass2');
  assert.equal(store.get('u1')?.passwordHash, 'hashed:newpass2');
});

test('changePassword: throws WRONG_PASSWORD on mismatch or missing user', async () => {
  const { service } = makeTestService([
    { id: 'u1', email: 'an@wyskil.vn', name: 'An', role: 'MEMBER', passwordHash: 'hashed:oldpass1', profession: null },
  ]);

  await assert.rejects(
    () => service.changePassword('u1', 'wrongpass', 'newpass2'),
    (err: unknown) => err instanceof DomainError && err.code === 'WRONG_PASSWORD',
  );

  await assert.rejects(
    () => service.changePassword('missing', 'oldpass1', 'newpass2'),
    (err: unknown) => err instanceof DomainError && err.code === 'WRONG_PASSWORD',
  );
});

test('changePassword: throws WEAK_PASSWORD when new password fails policy', async () => {
  const { service, store } = makeTestService([
    { id: 'u1', email: 'an@wyskil.vn', name: 'An', role: 'MEMBER', passwordHash: 'hashed:oldpass1', profession: null },
  ]);

  await assert.rejects(
    () => service.changePassword('u1', 'oldpass1', 'weakonlyletters'),
    (err: unknown) => err instanceof DomainError && err.code === 'WEAK_PASSWORD',
  );
  await assert.rejects(
    () => service.changePassword('u1', 'oldpass1', 'ab12'),
    (err: unknown) => err instanceof DomainError && err.code === 'WEAK_PASSWORD',
  );
  assert.equal(store.get('u1')?.passwordHash, 'hashed:oldpass1');
});

test('oauthLogin: creates a passwordless member on first login and reuses existing user by email', async () => {
  const { service, store } = makeTestService([]);
  const first = await service.oauthLogin({ email: '  Minh.OAuth@Gmail.com ', name: 'Minh Nguyen', locale: 'vi' });
  assert.equal(first.email, 'minh.oauth@gmail.com');
  assert.equal(first.name, 'Minh Nguyen');
  assert.equal(first.passwordHash, null);
  assert.equal(store.size, 1);

  const second = await service.oauthLogin({ email: 'minh.oauth@gmail.com', name: 'Other Name', locale: 'en' });
  assert.equal(second.id, first.id);
  assert.equal(store.size, 1);
});
