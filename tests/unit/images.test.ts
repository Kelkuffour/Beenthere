import { describe, expect, it } from 'vitest';
import sharp from 'sharp';
import { processImage, sniffImageType } from '@/server/images/pipeline';

async function photoWithGps(): Promise<Buffer> {
  return sharp({ create: { width: 2400, height: 1600, channels: 3, background: { r: 180, g: 90, b: 40 } } })
    .jpeg()
    .withExif({
      IFD0: { Make: 'TestCam', Model: 'Secret Model', Copyright: 'someone' },
      IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '5/1 33/1 0/1', GPSLongitudeRef: 'W', GPSLongitude: '0/1 11/1 0/1' },
    })
    .toBuffer();
}

describe('image pipeline', () => {
  it('detects real image types by content, not extension', async () => {
    const jpg = await photoWithGps();
    expect(sniffImageType(jpg)).toBe('jpeg');
    const png = await sharp({ create: { width: 400, height: 400, channels: 3, background: '#fff' } }).png().toBuffer();
    expect(sniffImageType(png)).toBe('png');
    expect(sniffImageType(Buffer.from('MZ\x90\x00\x03\x00\x00\x00\x04\x00\x00\x00\xff\xff'))).toBeNull(); // Windows executable
    expect(sniffImageType(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'))).toBeNull();
    expect(sniffImageType(Buffer.from('<!doctype html><html><body>hi</body></html>'))).toBeNull();
  });

  it('strips EXIF including GPS and produces WebP renditions', async () => {
    const input = await photoWithGps();
    expect((await sharp(input).metadata()).exif).toBeDefined();
    const out = await processImage(input);
    expect(out.renditions.map((r) => r.width)).toEqual([480, 960, 1600]);
    expect(out).toMatchObject({ width: 1600, height: 1067 });
    expect(out.dominantColor).toMatch(/^#[0-9a-f]{6}$/);
    for (const r of out.renditions) {
      const m = await sharp(r.data).metadata();
      expect(m.format).toBe('webp');
      expect(m.exif).toBeUndefined();
      expect(m.xmp).toBeUndefined();
      expect(r.data.includes(Buffer.from('TestCam'))).toBe(false);
      expect(r.data.includes(Buffer.from('GPS'))).toBe(false);
    }
  });

  it('rejects non-images, disguised files and tiny images', async () => {
    await expect(processImage(Buffer.from('MZ this is an exe pretending to be photo.jpg'))).rejects.toMatchObject({ code: 'invalid' });
    const fakeJpeg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(200, 0x41)]);
    await expect(processImage(fakeJpeg)).rejects.toMatchObject({ code: 'invalid' });
    const tiny = await sharp({ create: { width: 100, height: 100, channels: 3, background: '#000' } }).jpeg().toBuffer();
    await expect(processImage(tiny)).rejects.toMatchObject({ code: 'invalid' });
  });

  it('does not upscale smaller photos', async () => {
    const small = await sharp({ create: { width: 800, height: 600, channels: 3, background: '#357' } }).png().toBuffer();
    const out = await processImage(small);
    expect(out.width).toBe(800);
  });
});
