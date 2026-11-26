'use server';
import { catalogService } from './index';

/** Đếm lượt sao chép skill (thống kê, không ảnh hưởng quyền) */
export async function trackCopyAction(skillId: string) {
  if (typeof skillId !== 'string' || skillId.length > 64) return;
  await catalogService.recordCopy(skillId);
}
