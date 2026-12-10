/** Flattens Zod issues into { "path.to.field": "first message" }. Safe on client and server. */
export function zodFieldErrors(issues: { path: PropertyKey[]; message: string }[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const i of issues) {
    const key = i.path.map(String).join('.') || 'form';
    if (!out[key]) out[key] = i.message;
  }
  return out;
}
