import { ImageResponse } from 'next/og';

export const size = { width: 180, height: 180 };
export const contentType = 'image/png';

export default function AppleIcon() {
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', background: '#191919', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <svg width="112" height="112" viewBox="0 0 64 64"><circle cx="32" cy="32" r="20" fill="none" stroke="#ffffff" strokeWidth="7" /><circle cx="32" cy="32" r="6.5" fill="#ffffff" /></svg>
      </div>
    ),
    size,
  );
}
