'use client';

export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en">
      <body style={{ fontFamily: 'ui-sans-serif, system-ui, sans-serif', background: '#ffffff', color: '#191919', padding: '4rem 1.5rem' }}>
        <main style={{ maxWidth: 520, margin: '0 auto' }}>
          <h1 style={{ fontSize: 32, fontWeight: 500 }}>BeenThere is having trouble</h1>
          <p style={{ color: '#4a453e' }}>Something went wrong loading the site. Please try again in a moment.</p>
          <button type="button" onClick={reset} style={{ marginTop: 16, height: 44, padding: '0 20px', background: '#191919', color: '#ffffff', border: 0, borderRadius: 8 }}>Try again</button>
        </main>
      </body>
    </html>
  );
}
