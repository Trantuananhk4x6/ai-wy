import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { env } from '@/shared/config/env';
import { DomainError } from '@/shared/lib/errors';
import type { SecretCipher } from '../application/ports';

const VERSION = 'v1';

/**
 * Khóa 32 byte, đọc từ `REFUND_ENCRYPTION_KEY` ở dạng hex (64 ký tự) hoặc base64.
 * Chưa cấu hình → lỗi nghiệp vụ rõ ràng; không bao giờ lưu số tài khoản dạng thô.
 */
function keyBytes(raw: string | undefined): Buffer {
  const v = (raw ?? '').trim();
  if (!v) throw new DomainError('REFUND_ENCRYPTION_KEY_MISSING');
  const buf = /^[0-9a-fA-F]{64}$/.test(v) ? Buffer.from(v, 'hex') : Buffer.from(v, 'base64');
  if (buf.length !== 32) throw new DomainError('REFUND_ENCRYPTION_KEY_INVALID');
  return buf;
}

/**
 * Mã hóa dữ liệu nhạy cảm bằng AES-256-GCM (`node:crypto`).
 * Dạng lưu: `v1:<iv b64>:<tag b64>:<ciphertext b64>` – có thẻ xác thực nên dữ liệu bị sửa sẽ giải mã lỗi.
 */
export function makeSecretCipher(readKey: () => string | undefined = () => env().REFUND_ENCRYPTION_KEY): SecretCipher {
  return {
    encrypt(plain) {
      const iv = randomBytes(12);
      const c = createCipheriv('aes-256-gcm', keyBytes(readKey()), iv);
      const data = Buffer.concat([c.update(plain, 'utf8'), c.final()]);
      return [VERSION, iv.toString('base64'), c.getAuthTag().toString('base64'), data.toString('base64')].join(':');
    },

    decrypt(blob) {
      const [version, iv, tag, data] = (blob || '').split(':');
      if (version !== VERSION || !iv || !tag || !data) throw new DomainError('REFUND_CIPHER_INVALID');
      try {
        const dc = createDecipheriv('aes-256-gcm', keyBytes(readKey()), Buffer.from(iv, 'base64'));
        dc.setAuthTag(Buffer.from(tag, 'base64'));
        return Buffer.concat([dc.update(Buffer.from(data, 'base64')), dc.final()]).toString('utf8');
      } catch (e) {
        if (e instanceof DomainError) throw e;
        throw new DomainError('REFUND_CIPHER_INVALID');
      }
    },
  };
}
