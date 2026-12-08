export type AppToastKind = 'success' | 'info' | 'warning' | 'error';

export type AppToastInput = {
  title?: string;
  message: string;
  kind?: AppToastKind;
  durationMs?: number;
  onPress?: () => void;
};

export type AppToast = Required<Pick<AppToastInput, 'title' | 'message' | 'kind' | 'durationMs'>> & {
  id: number;
  onPress?: () => void;
};

type ToastListener = (toast: AppToast) => void;

const listeners = new Set<ToastListener>();
let nextToastId = 1;

const defaultTitles: Record<AppToastKind, string> = {
  success: 'All done',
  info: 'BookInn update',
  warning: 'Please note',
  error: 'Something went wrong',
};

/** Show a branded, temporary in-app banner at the top of the screen. */
export function showAppToast(input: AppToastInput): void {
  const message = input.message?.trim();
  const kind = input.kind || 'info';
  if (!message) return;

  const requestedDuration = Number(input.durationMs);
  const durationMs = Number.isFinite(requestedDuration)
    ? Math.max(1800, Math.min(8000, requestedDuration))
    : kind === 'error' ? 5200 : 4000;

  const toast: AppToast = {
    id: nextToastId++,
    title: input.title?.trim() || defaultTitles[kind],
    message,
    kind,
    durationMs,
    onPress: input.onPress,
  };

  listeners.forEach((listener) => listener(toast));
}

export function subscribeToAppToasts(listener: ToastListener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
