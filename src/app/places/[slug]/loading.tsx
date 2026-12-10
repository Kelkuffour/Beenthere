export default function Loading() {
  return (
    <div aria-busy="true" aria-label="Loading place">
      <div className="skeleton aspect-[4/3] w-full md:aspect-[21/9]" />
      <div className="wrap py-8">
        <div className="skeleton h-10 w-1/2 rounded-xs" />
        <div className="skeleton mt-3 h-4 w-1/3 rounded-xs" />
        <div className="mt-8 space-y-3">{Array.from({ length: 4 }, (_, i) => <div key={i} className="skeleton h-4 rounded-xs" style={{ width: `${90 - i * 12}%` }} />)}</div>
      </div>
    </div>
  );
}
