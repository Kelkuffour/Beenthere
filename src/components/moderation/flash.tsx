import { Notice } from '../ui/misc';

export function Flash({ msg }: { msg?: string | string[] }) {
  const m = Array.isArray(msg) ? msg[0] : msg;
  if (!m) return null;
  return <div className="mb-6"><Notice tone={m === 'Done.' ? 'success' : 'warning'}>{m.slice(0, 300)}</Notice></div>;
}
