import { ImageResponse } from 'next/og';

export const size = { width: 180, height: 180 };
export const contentType = 'image/png';

export default function AppleIcon() {
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', background: '#f6f2eb', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <svg width="120" height="120" viewBox="0 0 64 64"><path d="M32 54s-15-13-15-25a15 15 0 0 1 30 0c0 12-15 25-15 25z" fill="#b0431b" /><circle cx="32" cy="29" r="5.5" fill="#f6f2eb" /></svg>
      </div>
    ),
    size,
  );
}
