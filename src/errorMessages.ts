import { ApiClientError } from './services/api';

const TECHNICAL_ERROR_PATTERN = /(?:\bjava\b|\bexception\b|\bstack trace\b|\bnative module\b|\btypeerror\b|\breferenceerror\b|cannot read propert|undefined is not|network request failed|fetch failed|invariant violation|virtualizedlists should never|syntaxerror|hermes)/i;

/** Convert implementation/runtime errors into short, safe messages for app UI. */
export function userFacingError(error: unknown, fallback = 'Something went wrong. Please try again.'): string {
  if (error instanceof ApiClientError) {
    if (error.status === 401) return 'Your session needs attention. Please sign in again.';
    if (error.status === 403) return 'You do not have permission to complete this action.';
    if (error.status === 404) return 'We could not find what you requested.';
    if (error.status === 409) return 'This action conflicts with a recent update. Refresh and try again.';
    if (error.status === 422) return 'Some of the information needs attention. Please review and try again.';
    if (error.status === 429) return 'You are doing that a little too quickly. Please try again shortly.';
    if (error.status >= 500) return 'BookInn is having a temporary problem. Please try again shortly.';
    const safeMessage = error.message?.trim();
    if (safeMessage && safeMessage.length <= 180 && !TECHNICAL_ERROR_PATTERN.test(safeMessage)) return safeMessage;
    return fallback;
  }

  if (error instanceof TypeError) return 'We could not connect. Check your internet connection and try again.';
  const message = error instanceof Error ? error.message.trim() : '';
  if (!message || message.length > 180 || TECHNICAL_ERROR_PATTERN.test(message)) return fallback;
  return message;
}
