import Link from 'next/link';
import { cn } from '@/lib/cn';
import { formatDate, timeAgo } from '@/lib/domain/dates';
import { formatMoney } from '@/lib/domain/money';
import type { PostView } from '@/server/services/posts';
import { Avatar, Marks } from '../ui/misc';
import { Photo } from '../ui/photo';
import { photoAspect } from '@/lib/media';
import { DeletePostButton, HelpfulButton, SaveButton, ShareButton } from './actions';
import { IconFlag, IconStar } from '../icons';

function Byline({ post, size = 36 }: { post: PostView; size?: number }) {
  const name = post.author.displayName ?? post.author.username;
  return (
    <div className="flex min-w-0 items-center gap-2.5">
      <Link href={`/u/${post.author.username}`} className="shrink-0 rounded-full" aria-label={`${name}’s profile`}><Avatar name={name} avatarKey={post.author.avatarKey} size={size} /></Link>
      <div className="min-w-0 text-sm leading-tight">
        <Link href={`/u/${post.author.username}`} className="font-medium hover:underline hover:underline-offset-4">{name}</Link>
        <p className="meta mt-0.5 truncate">
          {post.visitDate ? <>Visited {formatDate(post.visitDate)}</> : <time dateTime={post.createdAt}>{timeAgo(post.createdAt)}</time>}
          {post.isFounding ? ' · First to share this place' : ''}
        </p>
      </div>
    </div>
  );
}

function Score({ rating }: { rating: number }) {
  return (
    <span className="inline-flex items-center gap-1 text-sm font-semibold" aria-label={`Rated ${rating} out of 5`}>
      <IconStar size={15} />{rating}<span className="font-normal text-ink-muted">/5</span>
    </span>
  );
}

function spendText(s: NonNullable<PostView['spending']>) {
  return s.partySize > 1
    ? `Spent ${formatMoney(s.amount, s.currency)} for ${s.partySize} · ${formatMoney(s.perPerson, s.currency)} each`
    : `Spent ${formatMoney(s.amount, s.currency)}`;
}

/**
 * Feed card: image-led, for masonry. Photo at its own proportions, then the
 * place, the caption, rating and spend, the contributor, and quiet actions.
 */
export function FeedCard({ post, signedIn, priority }: { post: PostView; signedIn: boolean; priority?: boolean }) {
  const cover = post.photos[0];
  const name = post.author.displayName ?? post.author.username;
  return (
    <article className="group/card" aria-labelledby={`feed-${post.id}`}>
      {cover ? (
        <Link href={`/places/${post.location.slug}#post-${post.id}`} className="group relative block" tabIndex={-1} aria-hidden>
          <Photo storageKey={cover.key} color={cover.color} alt="" aspect={photoAspect(cover.width, cover.height, 0.75, 1.5)} zoom priority={priority}
            sizes="(min-width: 1024px) 30vw, (min-width: 640px) 46vw, 100vw" maxWidth={960} className="rounded-photo" />
          {post.photos.length > 1 ? (
            <span className="absolute right-2.5 bottom-2.5 rounded-[6px] bg-surface px-1.5 py-0.5 text-[11px] font-medium text-ink tabular">1/{post.photos.length}</span>
          ) : null}
        </Link>
      ) : null}
      <div className={cn(cover ? 'mt-3' : 'rounded-photo border border-line bg-surface p-4')}>
        <h3 id={`feed-${post.id}`} className="text-[0.9375rem] leading-snug font-semibold tracking-[-0.01em]">
          <Link href={`/places/${post.location.slug}`} className="hover:underline hover:decoration-line-strong hover:underline-offset-4">{post.location.name}</Link>
        </h3>
        <p className="meta mt-0.5">{post.location.category} · {post.location.area}, {post.location.city}</p>
        {post.review || post.spending ? (
          <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
            {post.review ? <Score rating={post.review.rating} /> : null}
            {post.spending ? <span className="text-ink-muted">{spendText(post.spending)}</span> : null}
          </p>
        ) : null}
        {post.body ? <p className="mt-2 line-clamp-4 text-sm leading-relaxed text-ink-soft">{post.body}</p> : null}
        <div className="mt-3 flex items-center justify-between gap-2">
          <Byline post={post} size={28} />
        </div>
        <div className="-ml-2.5 mt-1 flex items-center">
          <HelpfulButton postId={post.id} initial={post.viewerHelpful} count={post.helpfulCount} signedIn={signedIn} disabled={post.isOwn} />
          <SaveButton locationId={post.location.id} initial={post.location.saved} signedIn={signedIn} placeName={post.location.name} />
          <ShareButton path={`/places/${post.location.slug}#post-${post.id}`} title={`${post.location.name} on BeenThere`} />
          <span className="sr-only">Shared by {name}</span>
        </div>
      </div>
    </article>
  );
}

/** Full experience: used on place profiles and personal journals. */
export function PostCard({ post, compact, signedIn, showPlace = true }: { post: PostView; compact?: boolean; signedIn: boolean; showPlace?: boolean }) {
  const name = post.author.displayName ?? post.author.username;
  const photos = compact ? post.photos.slice(0, 1) : post.photos;
  return (
    <article className="py-8 first:pt-2" aria-labelledby={`post-${post.id}-title`}>
      <header className="flex items-start justify-between gap-3">
        <Byline post={post} />
        {post.review ? <Score rating={post.review.rating} /> : null}
      </header>

      {showPlace ? (
        <h3 id={`post-${post.id}-title`} className="mt-4 text-lg leading-snug font-semibold tracking-[-0.015em]">
          <Link href={`/places/${post.location.slug}`} className="hover:underline hover:decoration-line-strong hover:underline-offset-4">{post.location.name}</Link>
          <span className="meta ml-2 font-normal">{post.location.area}, {post.location.city}</span>
        </h3>
      ) : <h3 id={`post-${post.id}-title`} className="sr-only">{post.kind === 'review' ? 'Review' : 'Photos'} by {name}</h3>}

      {post.body ? <p className={cn('mt-3 max-w-[66ch] leading-relaxed whitespace-pre-line text-ink-soft', compact && 'line-clamp-4')}>{post.body}</p> : null}

      {photos.length > 0 ? (
        <div className={cn('mt-4', photos.length > 1 ? 'scroll-row scroll-px-5 md:scroll-px-0 -mx-5 gap-2 px-5 md:mx-0 md:px-0' : 'max-w-xl')}>
          {photos.map((ph, i) => (
            <figure key={ph.id} className={cn(photos.length > 1 ? 'w-[72%] shrink-0 sm:w-[calc((100%-0.5rem)/2)] lg:w-[calc((100%-1rem)/3)]' : 'w-full')}>
              <Photo storageKey={ph.key} color={ph.color} alt={ph.caption ?? `${post.location.name}, ${ph.category}`}
                aspect={photos.length > 1 ? '4/5' : photoAspect(ph.width, ph.height)}
                sizes={photos.length > 1 ? '(min-width: 1024px) 22vw, (min-width: 640px) 40vw, 70vw' : '(min-width: 768px) 36rem, 100vw'} maxWidth={1600}
                className="rounded-photo" />
              {ph.caption && !compact ? <figcaption className="meta mt-1.5">{ph.caption}</figcaption> : null}
              <span className="sr-only">Photo {i + 1} of {photos.length}</span>
            </figure>
          ))}
        </div>
      ) : null}

      {post.review && (post.review.wouldRecommend !== null || post.review.wouldReturn !== null || (!compact && post.review.subRatings.length > 0)) ? (
        <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm">
          {post.review.wouldRecommend !== null ? <span className="text-ink-soft">{post.review.wouldRecommend ? 'Recommends it' : 'Doesn’t recommend it'}</span> : null}
          {post.review.wouldReturn !== null ? <span className="text-ink-soft">{post.review.wouldReturn ? 'Would go back' : 'Wouldn’t go back'}</span> : null}
          {!compact && post.review.subRatings.length > 0 ? (
            <dl className="flex flex-wrap gap-x-5 gap-y-1.5">
              {post.review.subRatings.map((s) => (
                <div key={s.slug} className="flex items-center gap-2"><dt className="meta">{s.name}</dt><dd className="flex items-center gap-1.5"><Marks value={s.score} size="sm" /><span className="sr-only">{s.score} out of 5</span></dd></div>
              ))}
            </dl>
          ) : null}
        </div>
      ) : null}

      {post.spending ? <p className="mt-3 text-sm text-ink">{spendText(post.spending)}</p> : null}

      <footer className="-ml-2.5 mt-3 flex flex-wrap items-center">
        <HelpfulButton postId={post.id} initial={post.viewerHelpful} count={post.helpfulCount} signedIn={signedIn} disabled={post.isOwn} />
        <ShareButton path={`/places/${post.location.slug}#post-${post.id}`} title={`${post.location.name} on BeenThere`} />
        {post.isOwn ? (
          <>
            {post.kind === 'review' ? <Link href={`/reviews/${post.id}/edit`} className="inline-flex h-11 items-center rounded-control px-2.5 text-sm text-ink-muted hover:bg-sunken hover:text-ink md:h-9">Edit</Link> : null}
            <DeletePostButton postId={post.id} />
          </>
        ) : (
          <Link href={`/report?type=post&id=${post.id}`} className="ml-auto inline-flex h-11 items-center gap-1.5 rounded-control px-2.5 text-sm text-ink-muted hover:bg-sunken hover:text-ink md:h-9" aria-label="Report this post">
            <IconFlag size={16} /><span className="hidden sm:inline">Report</span>
          </Link>
        )}
        {post.editedAt ? <span className="meta ml-2">Edited</span> : null}
      </footer>
    </article>
  );
}
