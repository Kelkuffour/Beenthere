export type AppErrorCode = 'unauthorized' | 'forbidden' | 'not_found' | 'invalid' | 'rate_limited' | 'conflict' | 'unavailable';

/** Errors whose message is safe to show to users. */
export class AppError extends Error {
  constructor(public readonly code: AppErrorCode, message: string, public readonly details?: Record<string, unknown>) {
    super(message);
    this.name = 'AppError';
  }
}

export type ActionResult<T = undefined> =
  | ({ ok: true } & ([T] extends [undefined] ? { data?: undefined } : { data: T }))
  | { ok: false; error: string; code: AppErrorCode; fieldErrors?: Record<string, string> };

/** Convert unknown errors into a safe ActionResult; logs unexpected ones. */
export function toActionError(err: unknown): { ok: false; error: string; code: AppErrorCode; fieldErrors?: Record<string, string> } {
  if (err instanceof AppError) {
    return { ok: false, error: err.message, code: err.code, fieldErrors: err.details?.fieldErrors as Record<string, string> | undefined };
  }
  const code = typeof err === 'object' && err && 'code' in err ? String((err as { code: unknown }).code) : '';
  if (code === '42501') return { ok: false, error: 'You are not allowed to do that.', code: 'forbidden' };
  if (code === '23505') return { ok: false, error: 'That already exists.', code: 'conflict' };
  if (code === '22023' || code === '23514') {
    const msg = err instanceof Error ? err.message : '';
    return { ok: false, error: msg && msg.length < 120 && !msg.includes('violates') ? capitalise(msg) + '.' : 'Some details were not valid.', code: 'invalid' };
  }
  console.error('[action] unexpected error', err);
  return { ok: false, error: 'Something went wrong on our side. Please try again.', code: 'unavailable' };
}

function capitalise(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function zodFieldErrors(issues: { path: PropertyKey[]; message: string }[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const i of issues) {
    const key = i.path.map(String).join('.') || 'form';
    if (!out[key]) out[key] = i.message;
  }
  return out;
}
