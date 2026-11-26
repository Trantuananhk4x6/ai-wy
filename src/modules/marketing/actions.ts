'use server';
import { getLocale } from 'next-intl/server';
import { isDomainError } from '@/shared/lib/errors';
import { marketingService } from './index';

export type FormState = { error?: string; ok?: boolean } | undefined;

export async function subscribeAction(_: FormState, form: FormData): Promise<FormState> {
  try {
    await marketingService.subscribe(String(form.get('email') || ''), await getLocale());
    return { ok: true };
  } catch (e) {
    if (isDomainError(e)) return { error: e.code };
    throw e;
  }
}

export async function logToolUsageAction(toolId: string, result: string) {
  await marketingService.logToolUsage(String(toolId), String(result));
}
