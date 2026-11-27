import { createHash, randomBytes } from 'node:crypto';
import type { InviteTokens } from '../application/ports';

/** Băm SHA-256 dạng hex – cột `organization_members.invite_token_hash` có unique index */
const sha256 = (token: string): string => createHash('sha256').update(token, 'utf8').digest('hex');

/**
 * Token lời mời: 32 byte ngẫu nhiên mật mã (crypto.randomBytes – KHÔNG dùng Math.random),
 * mã hóa base64url để đặt thẳng vào link. Link mời chứa token gốc; database chỉ lưu băm,
 * nên rò rỉ bản sao database cũng không dựng lại được link mời.
 */
export const inviteTokens: InviteTokens = {
  create() {
    const token = randomBytes(32).toString('base64url');
    return { token, hash: sha256(token) };
  },
  hash: sha256,
};
