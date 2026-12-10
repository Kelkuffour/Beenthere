const ASPECTS = ['4/5', '1/1', '3/4', '4/3', '4/5', '1/1', '4/3', '3/4'];

/** Route-level skeleton: the shapes of the page that is coming (photo cards, not spinners). */
export function ListSkeleton({ cards = 8, variant = 'grid' }: { cards?: number; variant?: 'grid' | 'masonry' }) {
  return (
    <div className="wrap py-10" aria-busy="true" aria-label="Loading">
      <div className="skeleton h-9 w-56 rounded-control" />
      <div className="skeleton mt-3 h-4 w-80 max-w-full rounded-control" />
      <div className={variant === 'masonry' ? 'masonry-feed mt-10' : 'mt-10 grid grid-cols-2 gap-x-3 gap-y-8 sm:gap-x-5 md:grid-cols-3 lg:grid-cols-4'}>
        {Array.from({ length: cards }, (_, i) => (
          <div key={i}>
            <div className="skeleton rounded-photo" style={{ aspectRatio: variant === 'masonry' ? ASPECTS[i % ASPECTS.length] : '4/5' }} />
            <div className="skeleton mt-3 h-4 w-3/4 rounded-control" />
            <div className="skeleton mt-2 h-3 w-1/2 rounded-control" />
          </div>
        ))}
      </div>
    </div>
  );
}
