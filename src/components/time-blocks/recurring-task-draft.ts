import { isAxiosError } from 'axios';
import { getErrorMessage } from '@/lib/error';

export interface RecurringTaskRow {
  id: number;
  title: string;
}

export function getRecurringTasksError(error: unknown, fallback: string): string {
  if (isAxiosError<{ message?: unknown }>(error)) {
    const message = error.response?.data?.message;
    if (Array.isArray(message)) {
      const firstMessage = message.find((entry): entry is string => typeof entry === 'string');
      if (firstMessage) return firstMessage;
    }
  }
  return getErrorMessage(error, fallback);
}
