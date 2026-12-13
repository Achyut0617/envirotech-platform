import { useSyncExternalStore } from 'react';
import { CheckCircle2, XCircle } from 'lucide-react';
import { ApiError } from '../lib/api';

type Toast = { id: number; kind: 'success' | 'error'; text: string };
let toasts: Toast[] = [];
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

function push(kind: Toast['kind'], text: string) {
  const id = Date.now() + Math.random();
  toasts = [...toasts, { id, kind, text }];
  emit();
  setTimeout(() => {
    toasts = toasts.filter((t) => t.id !== id);
    emit();
  }, kind === 'error' ? 6000 : 3000);
}

export const toast = {
  success: (text: string) => push('success', text),
  error: (err: unknown) => push('error', err instanceof ApiError || err instanceof Error ? err.message : String(err)),
};

export function Toaster() {
  const items = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => toasts,
  );
  return (
    <div className="pointer-events-none fixed bottom-4 right-4 z-[60] flex w-80 flex-col gap-2" aria-live="polite">
      {items.map((t) => (
        <div key={t.id} className={`pointer-events-auto flex items-start gap-2 rounded-lg px-4 py-3 text-sm shadow-lg ${t.kind === 'success' ? 'bg-slate-900 text-white' : 'bg-red-600 text-white'}`}>
          {t.kind === 'success' ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" /> : <XCircle className="mt-0.5 h-4 w-4 shrink-0" />}
          {t.text}
        </div>
      ))}
    </div>
  );
}

/** Ask, then run an action with error toast. Returns true if it ran. */
export async function confirmAction(question: string, action: () => Promise<unknown>, done = 'Done') {
  if (!window.confirm(question)) return false;
  try {
    await action();
    toast.success(done);
    return true;
  } catch (err) {
    toast.error(err);
    return false;
  }
}
