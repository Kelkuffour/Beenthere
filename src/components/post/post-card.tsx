import Link from 'next/link';
import { cn } from '@/lib/cn';
import { formatDate, timeAgo } from '@/lib/domain/dates';
import { formatMoney } from '@/lib/domain/money';
import type { PostView } from '@/server/services/posts';
import { Avatar, Marks } from '../ui/misc';
import { Photo } from '../ui/photo';
import { DeletePostButton, HelpfulButton, ShareButton } from './actions';
import { IconFlag } from '../icons';

export function PostCard({ post, compact, signedIn, showPlace = true }: { post: PostView; compact?: boolean; signedIn: boolean; showPlace?: boolean }) {
  const name = post.author.displayName ?? post.author.username;
  const photos = compact ? post.photos.slice(0, 1) : post.photos;
  return (
    <article className="border-t border-line pt-5" aria-labelledby={`post-${post.id}-title`}>
      <header className="mb-3 flex items-center gap-3">
        <Link href={`/u/${post.author.username}`} className="shrink-0" aria-label={`${name}’s profile`}><Avatar name={name} avatarKey={post.author.avatarKey} size={36} /></Link>
        <div className="min-w-0 flex-1 text-sm leading-tight">
          <Link href={`/u/${post.author.username}`} className="font-medium hover:underline">{name}</Link>
          {post.isFounding ? <span className="meta"> · first to discover this place</span> : null}
          <p className="meta mt-0.5">
            {post.visitDate ? <>Visited {formatDate(post.visitDate)} · </> : null}
            <time dateTime={post.createdAt}>{timeAgo(post.createdAt)}</time>
            {post.editedAt ? ' · edited' : ''}
          </p>
        </div>
      </header>

      {showPlace ? (
        <h3 id={`post-${post.id}-title`} className="font-display text-xl leading-snug">
          <Link href={`/places/${post.location.slug}`} className="hover:text-laterite-deep">{post.location.name}</Link>
          <span className="meta ml-2 font-sans">{post.location.area}, {post.location.city}</span>
        </h3>
      ) : <h3 id={`post-${post.id}-title`} className="sr-only">{post.kind === 'review' ? 'Review' : 'Photos'} by {name}</h3>}

      {photos.length > 0 ? (
        <div className={cn('mt-3', photos.length > 1 && 'scroll-row -mx-5 px-5 md:mx-0 md:px-0')}>
          {photos.map((ph, i) => (
            <figure key={ph.id} className={cn(photos.length > 1 ? 'w-[82%] shrink-0 sm:w-[60%] md:w-[48%]' : 'w-full')}>
              <Photo storageKey={ph.key} color={ph.color} alt={ph.caption ?? `${post.location.name} — ${ph.category}`}
                aspect={compact ? '4/3' : photos.length > 1 ? '4/5' : `${Math.max(ph.width / ph.height, 0.8)}`}
                sizes={compact ? '(min-width: 1024px) 30vw, 100vw' : '(min-width: 768px) 50vw, 85vw'} maxWidth={1600}
                priority={false} className="rounded-sm" />
              {ph.caption && !compact ? <figcaption className="meta mt-1.5">{ph.caption}</figcaption> : null}
              <span className="sr-only">Photo {i + 1} of {photos.length}</span>
            </figure>
          ))}
        </div>
      ) : null}

      {post.review ? (
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1">
          <span className="inline-flex items-center gap-2" aria-label={`Rated ${post.review.rating} out of 5`}>
            <span className="font-display text-lg font-semibold">{post.review.rating}</span><Marks value={post.review.rating} />
          </span>
          {post.review.wouldRecommend !== null ? <span className="meta">{post.review.wouldRecommend ? 'Recommends' : 'Doesn’t recommend'}</span> : null}
          {post.review.wouldReturn !== null ? <span className="meta">{post.review.wouldReturn ? 'Would go back' : 'Wouldn’t go back'}</span> : null}
        </div>
      ) : null}

      {post.body ? <p className={cn('mt-3 text-[1.02rem] leading-relaxed whitespace-pre-line text-ink-soft', compact && 'line-clamp-4')}>{post.body}</p> : null}

      {!compact && post.review && post.review.subRatings.length > 0 ? (
        <dl className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-xs text-ink-muted">
          {post.review.subRatings.map((s) => (
            <div key={s.slug} className="flex gap-1.5"><dt>{s.name}</dt><dd className="font-medium text-ink tabular-nums">{s.score}/5</dd></div>
          ))}
        </dl>
      ) : null}

      {post.spending ? (
        <p className="mt-3 text-sm">
          Spent <strong className="font-medium">{formatMoney(post.spending.amount, post.spending.currency)}</strong> for {post.spending.partySize} {post.spending.partySize === 1 ? 'person' : 'people'}
          {post.spending.partySize > 1 ? <span className="meta"> · {formatMoney(post.spending.perPerson, post.spending.currency)} each</span> : null}
        </p>
      ) : null}

      <footer className="-ml-2 mt-3 flex flex-wrap items-center gap-1">
        <HelpfulButton postId={post.id} initial={post.viewerHelpful} count={post.helpfulCount} signedIn={signedIn} disabled={post.isOwn} />
        <ShareButton path={`/places/${post.location.slug}#post-${post.id}`} title={`${post.location.name} on BeenThere`} />
        {post.isOwn ? (
          <>
            {post.kind === 'review' ? <Link href={`/reviews/${post.id}/edit`} className="inline-flex h-9 items-center rounded-xs px-2 text-xs font-medium text-ink-soft hover:bg-paper-sunk">Edit</Link> : null}
            <DeletePostButton postId={post.id} />
          </>
        ) : (
          <Link href={`/report?type=post&id=${post.id}`} className="inline-flex h-9 items-center gap-1.5 rounded-xs px-2 text-xs text-ink-muted hover:bg-paper-sunk hover:text-ink" aria-label="Report this post">
            <IconFlag size={16} /> Report
          </Link>
        )}
      </footer>
    </article>
  );
}
