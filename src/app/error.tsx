'use client';

import { useEffect } from 'react';
import Link from 'next/link';

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { console.error(error); }, [error]);
  const forbidden = /moderators only|forbidden/i.test(error.message);
  return (
    <div className="wrap-narrow py-20 md:py-28">
      <h1 className="display-lg">{forbidden ? 'You can’t do that' : 'Something went wrong'}</h1>
      <p className="mt-4 text-ink-muted">{forbidden ? 'Your account doesn’t have access to this.' : 'Sorry, this page didn’t load. It’s probably temporary.'}</p>
      {error.digest ? <p className="meta mt-2">Reference: {error.digest}</p> : null}
      <div className="mt-6 flex gap-5">
        {!forbidden ? <button type="button" onClick={reset} className="h-11 rounded-control bg-ink px-5 text-sm font-medium text-canvas hover:bg-ink-soft">Try again</button> : null}
        <Link className="link self-center" href="/">Go home</Link>
      </div>
    </div>
  );
}
