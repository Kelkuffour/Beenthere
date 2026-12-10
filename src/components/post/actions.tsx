'use client';

import { useOptimistic, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { cn } from '@/lib/cn';
import { deletePostAction } from '@/app/actions/contributions';
import { followAction, helpfulAction, saveAction, visitAction } from '@/app/actions/engagement';
import { IconBookmark, IconCheck, IconShare, IconThumb } from '../icons';

function useSignInRedirect() {
  const router = useRouter();
  return () => router.push(`/login?next=${encodeURIComponent(window.location.pathname + window.location.search)}`);
}

const actionBtn = 'press pop inline-flex h-11 items-center gap-1.5 rounded-control px-2.5 text-sm text-ink-muted hover:bg-sunken hover:text-ink disabled:opacity-60 md:h-9';
const outlineBtn = 'press pop inline-flex h-11 items-center gap-2 rounded-control border px-4 text-sm font-medium';

export function HelpfulButton({ postId, photoId, initial, count, signedIn, disabled }: { postId?: string; photoId?: string; initial: boolean; count: number; signedIn: boolean; disabled?: boolean }) {
  const [state, setState] = useState({ on: initial, count });
  const [optimistic, setOptimistic] = useOptimistic(state);
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const toSignIn = useSignInRedirect();
  return (
    <span className="inline-flex items-center">
      <button
        type="button"
        className={cn(actionBtn, optimistic.on && 'text-accent')}
        aria-pressed={optimistic.on}
        disabled={disabled}
        title={disabled ? 'You can’t mark your own contribution as helpful' : undefined}
        onClick={() => {
          if (!signedIn) return toSignIn();
          const next = !optimistic.on;
          start(async () => {
            setOptimistic({ on: next, count: optimistic.count + (next ? 1 : -1) });
            const r = await helpfulAction(postId ? { postId } : { photoId }, next);
            if (r.ok) { setState({ on: r.data.helpful, count: r.data.count }); setError(null); }
            else setError(r.error);
          });
        }}
      >
        <IconThumb size={18} filled={optimistic.on} />
        Helpful{optimistic.count > 0 ? <span className="tabular">{optimistic.count}</span> : null}
        <span className="sr-only">{pending ? ' (saving)' : ''}</span>
      </button>
      {error ? <span role="alert" className="ml-2 text-xs text-danger">{error}</span> : null}
    </span>
  );
}

export function SaveButton({ locationId, initial, signedIn, variant = 'action', placeName }: { locationId: string; initial: boolean; signedIn: boolean; variant?: 'action' | 'button' | 'icon'; placeName?: string }) {
  const [saved, setSaved] = useState(initial);
  const [optimistic, setOptimistic] = useOptimistic(saved);
  const [, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const toSignIn = useSignInRedirect();
  const cls = variant === 'button'
    ? cn(outlineBtn, optimistic ? 'border-accent bg-accent-wash text-accent-deep' : 'border-line-strong bg-surface hover:border-ink hover:bg-sunken')
    : variant === 'icon'
      ? cn('press pop grid size-11 place-items-center rounded-control', optimistic ? 'text-accent' : 'text-ink-muted hover:bg-sunken hover:text-ink')
      : cn(actionBtn, optimistic && 'text-accent');
  return (
    <>
      <button type="button" aria-pressed={optimistic} className={cls} aria-label={variant === 'icon' ? `${optimistic ? 'Saved' : 'Save'}${placeName ? ` ${placeName}` : ''}` : undefined}
        onClick={() => {
          if (!signedIn) return toSignIn();
          start(async () => {
            setOptimistic(!optimistic);
            const r = await saveAction(locationId, !optimistic);
            if (r.ok) { setSaved(r.data.saved); setError(null); } else setError(r.error);
          });
        }}>
        <IconBookmark size={variant === 'icon' ? 20 : 18} filled={optimistic} />
        {variant === 'icon' ? null : optimistic ? 'Saved' : 'Save'}
      </button>
      {error ? <span role="alert" className="text-xs text-danger">{error}</span> : null}
    </>
  );
}

export function ShareButton({ path, title, variant = 'action' }: { path: string; title: string; variant?: 'action' | 'button' }) {
  const [copied, setCopied] = useState(false);
  const cls = variant === 'button'
    ? cn(outlineBtn, 'border-line-strong bg-surface hover:border-ink hover:bg-sunken')
    : actionBtn;
  return (
    <button type="button" className={cls}
      onClick={async () => {
        const url = new URL(path, window.location.origin).toString();
        if (navigator.share) {
          try { await navigator.share({ title, url }); return; } catch { /* cancelled */ return; }
        }
        await navigator.clipboard.writeText(url);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      }}>
      {copied ? <IconCheck size={18} /> : <IconShare size={18} />}
      <span aria-live="polite">{copied ? 'Link copied' : 'Share'}</span>
    </button>
  );
}

export function FollowButton({ username, initial, signedIn }: { username: string; initial: boolean; signedIn: boolean }) {
  const [following, setFollowing] = useState(initial);
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const toSignIn = useSignInRedirect();
  return (
    <span className="inline-flex flex-col">
      <button type="button" disabled={pending} aria-pressed={following}
        className={cn('press h-10 rounded-control px-4 text-sm font-medium', following ? 'border border-line-strong bg-surface text-ink hover:border-ink' : 'bg-ink text-canvas hover:bg-ink-soft')}
        onClick={() => {
          if (!signedIn) return toSignIn();
          start(async () => {
            const r = await followAction(username, !following);
            if (r.ok) { setFollowing(r.data.following); setError(null); } else setError(r.error);
          });
        }}>
        {following ? 'Following' : 'Follow'}
      </button>
      {error ? <span role="alert" className="mt-1 text-xs text-danger">{error}</span> : null}
    </span>
  );
}

export function BeenThereButton({ locationId, visitedOn, signedIn }: { locationId: string; visitedOn: string | null; signedIn: boolean }) {
  const [visited, setVisited] = useState(visitedOn);
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const toSignIn = useSignInRedirect();
  return (
    <span className="inline-flex flex-col">
      <button type="button" disabled={pending} aria-pressed={!!visited}
        className={cn(outlineBtn, visited ? 'border-accent bg-accent-wash text-accent-deep' : 'border-line-strong bg-surface hover:border-ink hover:bg-sunken')}
        onClick={() => {
          if (!signedIn) return toSignIn();
          start(async () => {
            const today = new Date().toISOString().slice(0, 10);
            const r = await visitAction(locationId, visited ? null : today);
            if (r.ok) { setVisited(visited ? null : today); setError(null); } else setError(r.error);
          });
        }}>
        <IconCheck size={18} />
        {visited ? 'Been there' : 'I’ve been here'}
      </button>
      {error ? <span role="alert" className="mt-1 text-xs text-danger">{error}</span> : null}
    </span>
  );
}

export function DeletePostButton({ postId, label = 'Delete', goToPlace }: { postId: string; label?: string; goToPlace?: boolean }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();
  return (
    <>
      <button type="button" disabled={pending} className={cn(actionBtn, 'hover:text-danger')}
        onClick={() => {
          if (!window.confirm('Delete this post and its photos? This can’t be undone.')) return;
          start(async () => {
            const r = await deletePostAction(postId);
            if (!r.ok) setError(r.error); else if (goToPlace) router.push(`/places/${r.data.slug}`); else router.refresh();
          });
        }}>
        {pending ? 'Deleting…' : label}
      </button>
      {error ? <span role="alert" className="text-xs text-danger">{error}</span> : null}
    </>
  );
}
