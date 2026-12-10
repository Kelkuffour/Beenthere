/** Route-level skeleton for list pages (feed, search). */
export function ListSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <div className="wrap py-10" aria-busy="true" aria-label="Loading">
      <div className="skeleton h-10 w-2/3 max-w-md rounded-xs" />
      <div className="mt-8 space-y-5">
        {Array.from({ length: rows }, (_, i) => (
          <div key={i} className="flex items-center gap-4"><div className="skeleton size-[72px] shrink-0 rounded-sm" /><div className="flex-1 space-y-2"><div className="skeleton h-4 w-1/2 rounded-xs" /><div className="skeleton h-3 w-1/3 rounded-xs" /></div></div>
        ))}
      </div>
    </div>
  );
}
