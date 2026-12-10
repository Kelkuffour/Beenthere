'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { createCollectionAction, deleteCollectionAction, updateCollectionAction, collectionItemAction } from '@/app/actions/engagement';
import { Field, Input, Textarea, Checkbox, FormError } from '../ui/field';
import { Button } from '../ui/button';

export function CollectionForm({ collection, onDone }: { collection?: { id: string; title: string; description: string | null; isPublic: boolean }; onDone?: () => void }) {
  const router = useRouter();
  const [title, setTitle] = useState(collection?.title ?? '');
  const [description, setDescription] = useState(collection?.description ?? '');
  const [isPublic, setPublic] = useState(collection?.isPublic ?? false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [pending, start] = useTransition();
  const id = collection?.id ?? 'new';
  return (
    <form className="space-y-4" onSubmit={(e) => {
      e.preventDefault();
      start(async () => {
        const input = { title, description, isPublic };
        const res = collection ? await updateCollectionAction(collection.id, input) : await createCollectionAction(input);
        if (!res.ok) { setError(res.error); setFieldErrors(res.fieldErrors ?? {}); return; }
        if (!collection && res.ok && 'data' in res && res.data) router.push(`/collections/${(res.data as { id: string }).id}`);
        else { router.refresh(); onDone?.(); }
      });
    }}>
      <Field label="Title" htmlFor={`c-title-${id}`} error={fieldErrors.title}><Input id={`c-title-${id}`} value={title} onChange={(e) => setTitle(e.target.value)} maxLength={80} required /></Field>
      <Field label="Description" htmlFor={`c-desc-${id}`} optional error={fieldErrors.description}><Textarea id={`c-desc-${id}`} value={description} onChange={(e) => setDescription(e.target.value)} maxLength={500} className="min-h-20" /></Field>
      <Checkbox checked={isPublic} onChange={(e) => setPublic(e.target.checked)} label="Public" hint="Anyone with the link can see it, and it can appear on your profile." />
      <FormError message={error} />
      <Button type="submit" pending={pending}>{collection ? 'Save' : 'Create collection'}</Button>
    </form>
  );
}

export function CollectionOwnerTools({ collection }: { collection: { id: string; title: string; description: string | null; isPublic: boolean } }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="mt-4">
      <div className="flex flex-wrap gap-4 text-sm">
        <button type="button" className="inline-flex h-11 items-center underline decoration-line-strong underline-offset-4 hover:text-accent md:h-9" onClick={() => setEditing((v) => !v)}>{editing ? 'Cancel editing' : 'Edit details'}</button>
        <button type="button" className="inline-flex h-11 items-center text-ink-muted underline decoration-line-strong underline-offset-4 hover:text-danger md:h-9" disabled={pending} onClick={() => {
          if (!window.confirm(`Delete “${collection.title}”? The places stay on BeenThere.`)) return;
          start(async () => { const r = await deleteCollectionAction(collection.id); if (r.ok) router.push('/saved'); else setError(r.error); });
        }}>{pending ? 'Deleting…' : 'Delete collection'}</button>
      </div>
      {error ? <p role="alert" className="mt-2 text-xs text-danger">{error}</p> : null}
      {editing ? <div className="mt-5 max-w-lg"><CollectionForm collection={collection} onDone={() => setEditing(false)} /></div> : null}
    </div>
  );
}

export function RemoveFromCollection({ collectionId, locationId }: { collectionId: string; locationId: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <button type="button" disabled={pending} className="inline-flex h-11 items-center rounded-control px-2.5 text-sm text-ink-muted hover:bg-sunken hover:text-danger md:h-9"
      onClick={() => start(async () => { const r = await collectionItemAction(collectionId, locationId, false); if (r.ok) router.refresh(); })}>
      {pending ? 'Removing…' : 'Remove'}
    </button>
  );
}
