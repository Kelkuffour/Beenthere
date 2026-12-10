'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { deleteAccountAction, setAvatarAction, updateProfileAction } from '@/app/actions/account';
import { Field, Input, Select, Textarea, Checkbox, FormError } from '../ui/field';
import { Button } from '../ui/button';
import { Avatar, Notice } from '../ui/misc';
import { compressImage, uploadWithProgress } from '../upload/compress';

interface ProfileValues { username: string; displayName: string; bio: string; homeCitySlug: string; visitsPublic: boolean; savedPublic: boolean }

export function ProfileForm({ initial, cities }: { initial: ProfileValues; cities: { slug: string; name: string }[] }) {
  const router = useRouter();
  const [v, setV] = useState(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [pending, start] = useTransition();
  const text = (k: 'username' | 'displayName' | 'bio' | 'homeCitySlug') => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => { setSaved(false); setV((s) => ({ ...s, [k]: e.target.value })); };
  return (
    <form className="space-y-5" onSubmit={(e) => {
      e.preventDefault();
      start(async () => {
        const res = await updateProfileAction(v);
        if (!res.ok) { setError(res.error); setErrors(res.fieldErrors ?? {}); return; }
        setError(null); setErrors({}); setSaved(true); router.refresh();
      });
    }}>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Username" htmlFor="username" error={errors.username}><Input id="username" value={v.username} onChange={text('username')} maxLength={24} /></Field>
        <Field label="Display name" htmlFor="displayName" optional error={errors.displayName}><Input id="displayName" value={v.displayName} onChange={text('displayName')} maxLength={60} /></Field>
      </div>
      <Field label="Bio" htmlFor="bio" optional error={errors.bio}><Textarea id="bio" value={v.bio} onChange={text('bio')} maxLength={280} className="min-h-20" /></Field>
      <Field label="Home city" htmlFor="homeCitySlug" optional>
        <Select id="homeCitySlug" value={v.homeCitySlug} onChange={text('homeCitySlug')} className="max-w-64">
          <option value="">Not set</option>{cities.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}
        </Select>
      </Field>
      <fieldset className="space-y-3 border-t border-line pt-5">
        <legend className="mb-2 text-sm font-medium">Privacy</legend>
        <Checkbox checked={v.visitsPublic} onChange={(e) => { setSaved(false); setV((s) => ({ ...s, visitsPublic: e.target.checked })); }}
          label="Show the places I’ve been on my profile" hint="Off by default. Your posts and reviews are always public." />
        <Checkbox checked={v.savedPublic} onChange={(e) => { setSaved(false); setV((s) => ({ ...s, savedPublic: e.target.checked })); }}
          label="Let people see my saved places" hint="Collections have their own public/private setting." />
      </fieldset>
      <FormError message={error} />
      <div className="flex items-center gap-4">
        <Button type="submit" pending={pending}>Save profile</Button>
        {saved ? <span role="status" className="text-sm text-success">Saved</span> : null}
      </div>
    </form>
  );
}

export function AvatarForm({ name, avatarKey }: { name: string; avatarKey: string | null }) {
  const router = useRouter();
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <div className="flex items-center gap-5">
      <Avatar name={name} avatarKey={avatarKey} size={72} />
      <div className="space-y-2 text-sm">
        <label className="link cursor-pointer">
          {status ?? 'Upload a new photo'}
          <input type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif" className="sr-only" disabled={pending || status !== null}
            onChange={async (e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              if (!file) return;
              setError(null);
              try {
                setStatus('Preparing…');
                const blob = await compressImage(file);
                setStatus('Uploading…');
                const up = await uploadWithProgress(blob, (f) => setStatus(`Uploading ${Math.round(f * 100)}%`));
                start(async () => {
                  const r = await setAvatarAction(up.id);
                  setStatus(null);
                  if (!r.ok) setError(r.error); else router.refresh();
                });
              } catch (err) { setStatus(null); setError(err instanceof Error ? err.message : 'Upload failed'); }
            }} />
        </label>
        {avatarKey ? <button type="button" className="block text-ink-soft hover:text-danger" onClick={() => start(async () => { await setAvatarAction(null); router.refresh(); })}>Remove photo</button> : null}
        {error ? <p role="alert" className="text-xs text-danger">{error}</p> : null}
      </div>
    </div>
  );
}

export function DeleteAccount({ username }: { username: string }) {
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [pending, start] = useTransition();
  if (done) return <Notice tone="success">Your account has been deleted. <Link className="link" href="/">Return home</Link></Notice>;
  return (
    <form className="space-y-4" onSubmit={(e) => {
      e.preventDefault();
      start(async () => {
        const r = await deleteAccountAction(confirm);
        if (r.ok) setDone(true); else setError(r.error);
      });
    }}>
      <p className="text-sm text-ink-soft">
        This permanently deletes your account, profile, photos, reviews, saved places and collections. Places you added stay on BeenThere
        (without your name) so others’ photos and reviews aren’t lost. This can’t be undone, so download your data first if you want a copy.
      </p>
      <Field label={<>Type <strong>{username}</strong> to confirm</>} htmlFor="confirm-delete">
        <Input id="confirm-delete" value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="off" className="max-w-64" />
      </Field>
      <FormError message={error} />
      <Button type="submit" variant="danger" pending={pending} disabled={confirm.trim().toLowerCase() !== username.toLowerCase()}>Delete my account</Button>
    </form>
  );
}
