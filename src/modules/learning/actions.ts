'use server';
import { getCurrentUser } from '@/modules/identity';
import { learningService } from './index';

export async function markLessonDoneAction(form: FormData) {
  const user = await getCurrentUser();
  const lessonId = String(form.get('lessonId') || '');
  if (user && lessonId) await learningService.markDone(user.id, lessonId);
}
