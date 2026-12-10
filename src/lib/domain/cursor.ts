/** Opaque keyset-pagination cursors: base64url(JSON [sortKey, id]). */
export type CursorValue = string | number;

export function encodeCursor(sortKey: CursorValue, id: string): string {
  return Buffer.from(JSON.stringify([sortKey, id]), 'utf8').toString('base64url');
}

export function decodeCursor(cursor: string | null | undefined): { sortKey: CursorValue; id: string } | null {
  if (!cursor || cursor.length > 200) return null;
  try {
    const parsed: unknown = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8'));
    if (!Array.isArray(parsed) || parsed.length !== 2) return null;
    const [sortKey, id] = parsed as unknown[];
    if ((typeof sortKey !== 'string' && typeof sortKey !== 'number') || typeof id !== 'string') return null;
    if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
    if (typeof sortKey === 'number' && !Number.isFinite(sortKey)) return null;
    return { sortKey, id };
  } catch {
    return null;
  }
}
