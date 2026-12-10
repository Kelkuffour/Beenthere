export default function Loading() {
  return (
    <div className="wrap py-10" aria-busy="true" aria-label="Loading">
      <div className="skeleton h-10 w-2/3 max-w-md rounded-xs" />
      <div className="skeleton mt-4 h-4 w-1/2 max-w-sm rounded-xs" />
      <div className="mt-10 grid grid-cols-2 gap-5 md:grid-cols-4">
        {Array.from({ length: 8 }, (_, i) => <div key={i}><div className="skeleton aspect-[4/5] rounded-sm" /><div className="skeleton mt-3 h-4 w-3/4 rounded-xs" /></div>)}
      </div>
    </div>
  );
}
