'use client';

import { useRef, useState, useTransition } from 'react';
import { collectionItemAction, createCollectionAction } from '@/app/actions/engagement';

export function CollectionPicker({ locationId, collections }: { locationId: string; collections: { id: string; title: string; contains: boolean }[] }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [items, setItems] = useState(collections);
  const [title, setTitle] = useState('');
  const [isPublic, setIsPublic] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  return (
    <>
      <button type="button" onClick={() => dialog.current?.showModal()} className="link text-ink-soft">
        Add to a collection
      </button>
      <dialog ref={dialog} aria-labelledby="collections-title"
        className="m-auto w-[min(92vw,26rem)] rounded-panel bg-surface p-0 text-ink shadow-float backdrop:bg-ink/40">
        <div className="p-5">
          <h2 id="collections-title" className="display-sm">Add to a collection</h2>
          {items.length === 0 ? <p className="meta mt-2">You don’t have any collections yet.</p> : null}
          <ul className="mt-4 max-h-64 space-y-1 overflow-y-auto">
            {items.map((c) => (
              <li key={c.id}>
                <label className="flex cursor-pointer items-center gap-3 rounded-control px-1 py-2 hover:bg-sunken">
                  <input type="checkbox" className="size-[18px] accent-accent" checked={c.contains} disabled={pending}
                    onChange={(e) => {
                      const on = e.target.checked;
                      setItems((xs) => xs.map((x) => (x.id === c.id ? { ...x, contains: on } : x)));
                      start(async () => {
                        const r = await collectionItemAction(c.id, locationId, on);
                        if (!r.ok) { setError(r.error); setItems((xs) => xs.map((x) => (x.id === c.id ? { ...x, contains: !on } : x))); }
                      });
                    }} />
                  <span className="text-sm">{c.title}</span>
                </label>
              </li>
            ))}
          </ul>
          <form className="mt-4 border-t border-line pt-4"
            onSubmit={(e) => {
              e.preventDefault();
              start(async () => {
                const r = await createCollectionAction({ title, isPublic }, locationId);
                if (r.ok) { setItems((xs) => [{ id: r.data.id, title, contains: true }, ...xs]); setTitle(''); setError(null); }
                else setError(r.error);
              });
            }}>
            <label htmlFor="new-collection" className="text-sm font-medium">New collection</label>
            <div className="mt-1.5 flex gap-2">
              <input id="new-collection" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={80} required placeholder="e.g. Weekend spots"
                className="h-10 flex-1 rounded-control border border-line-strong bg-canvas px-3 text-sm focus:border-ink focus:outline-none" />
              <button disabled={pending || !title.trim()} className="h-10 rounded-control bg-ink px-3 text-sm text-canvas disabled:opacity-50">Create</button>
            </div>
            <label className="mt-2 flex items-center gap-2 text-xs text-ink-soft">
              <input type="checkbox" checked={isPublic} onChange={(e) => setIsPublic(e.target.checked)} className="accent-accent" /> Public (anyone with the link can see it)
            </label>
          </form>
          {error ? <p role="alert" className="mt-3 text-xs text-danger">{error}</p> : null}
          <div className="mt-5 text-right">
            <button type="button" onClick={() => dialog.current?.close()} className="h-10 rounded-control px-4 text-sm font-medium hover:bg-sunken">Done</button>
          </div>
        </div>
      </dialog>
    </>
  );
}
