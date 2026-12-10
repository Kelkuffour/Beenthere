import 'server-only';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { env } from '../env';
import { supabaseAdmin } from '../supabase/admin';

/** Where processed media lives. Swappable (Supabase Storage, local disk, R2…). */
export interface ImageStore {
  put(key: string, data: Buffer, contentType: string): Promise<void>;
  removePrefixes(prefixes: string[]): Promise<void>;
}

const KEY_RE = /^[a-z0-9][a-z0-9/_.-]*$/;
function assertKey(key: string) {
  if (!KEY_RE.test(key) || key.includes('..')) throw new Error(`invalid storage key: ${key}`);
}

export const LOCAL_MEDIA_ROOT = resolve(process.cwd(), '.data/uploads');

class LocalStore implements ImageStore {
  async put(key: string, data: Buffer) {
    assertKey(key);
    const path = join(LOCAL_MEDIA_ROOT, key);
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, data);
  }
  async removePrefixes(prefixes: string[]) {
    for (const p of prefixes) {
      assertKey(p);
      await rm(join(LOCAL_MEDIA_ROOT, p), { recursive: true, force: true });
    }
  }
}

class SupabaseStore implements ImageStore {
  private bucket = 'media';
  async put(key: string, data: Buffer, contentType: string) {
    assertKey(key);
    const { error } = await supabaseAdmin().storage.from(this.bucket).upload(key, data, {
      contentType,
      cacheControl: '31536000',
      upsert: false,
    });
    if (error) throw new Error(`storage upload failed: ${error.message}`);
  }
  async removePrefixes(prefixes: string[]) {
    const client = supabaseAdmin().storage.from(this.bucket);
    const files: string[] = [];
    for (const p of prefixes) {
      assertKey(p);
      const { data } = await client.list(p, { limit: 100 });
      for (const f of data ?? []) files.push(`${p}/${f.name}`);
    }
    for (let i = 0; i < files.length; i += 100) {
      const { error } = await client.remove(files.slice(i, i + 100));
      if (error) throw new Error(`storage delete failed: ${error.message}`);
    }
  }
}

let store: ImageStore | null = null;
export function imageStore(): ImageStore {
  store ??= env().STORAGE_DRIVER === 'supabase' ? new SupabaseStore() : new LocalStore();
  return store;
}
