import { randomBytes } from 'node:crypto';
// ID ngắn, khó đoán, sắp xếp được theo thời gian
export function createId(): string {
  return Date.now().toString(36) + randomBytes(8).toString('hex');
}
