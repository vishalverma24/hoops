import type { Tournament } from '../api/types';

/** Logos the website ships with (in public/logos): served as static files, cached by the browser, nothing from the API. */
export const BUILT_IN_LOGOS: { path: string; label: string }[] = [
  { path: '/logos/agra.webp', label: 'Agra Basketball Academy' },
  { path: '/logos/playnation.webp', label: 'Play Nation Sports Hub' },
];

/** Tournaments made before logos existed: matched by name. */
const BY_NAME: [RegExp, string][] = [
  [/\bagra\b/i, '/logos/agra.webp'],
  [/play\s*nation/i, '/logos/playnation.webp'],
  [/play\s*ball\s*cup/i, '/logos/playnation.webp'], // PlayBall Cup is a Play Nation tournament
];

/** The tournament's logo: the one the Admin picked, else a built-in one matching its name, else none. */
export function tournamentLogo(t: Pick<Tournament, 'name' | 'logo'>): string | null {
  if (t.logo) return t.logo;
  return BY_NAME.find(([re]) => re.test(t.name))?.[1] ?? null;
}

/** Shrinks an uploaded image to a square of at most `size` px (centred crop) and returns it as a WebP data URL. */
export function logoFromFile(file: File, size = 256): Promise<string> {
  return imageFromFile(file, { width: size, height: size, fit: 'cover' });
}

/** A wide banner: cropped to 3:1 and at most 1200 × 400. */
export function bannerFromFile(file: File): Promise<string> {
  return imageFromFile(file, { width: 1200, height: 400, fit: 'cover' });
}

/** A sponsor logo: the whole image kept (no crop), fitted inside 320 × 160 on a transparent background. */
export function sponsorFromFile(file: File): Promise<string> {
  return imageFromFile(file, { width: 320, height: 160, fit: 'contain' });
}

/**
 * Resizes an uploaded image in the browser and returns a small WebP (PNG if unsupported) data URL.
 * cover: fill width × height, cropping the overflow; contain: fit inside, keeping the whole image.
 */
export async function imageFromFile(file: File, o: { width: number; height: number; fit: 'cover' | 'contain' }): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = () => reject(new Error("That file isn't an image we can read"));
      i.src = url;
    });
    const iw = img.naturalWidth;
    const ih = img.naturalHeight;
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error("This browser can't resize images");
    if (o.fit === 'cover') {
      // Crop the centre to the target shape, then shrink (never enlarge).
      const ratio = o.width / o.height;
      const sw = Math.min(iw, ih * ratio);
      const sh = sw / ratio;
      const scale = Math.min(1, o.width / sw);
      canvas.width = Math.round(sw * scale);
      canvas.height = Math.round(sh * scale);
      ctx.drawImage(img, (iw - sw) / 2, (ih - sh) / 2, sw, sh, 0, 0, canvas.width, canvas.height);
    } else {
      const scale = Math.min(1, o.width / iw, o.height / ih);
      canvas.width = Math.round(iw * scale);
      canvas.height = Math.round(ih * scale);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    }
    const webp = canvas.toDataURL('image/webp', 0.85);
    return webp.startsWith('data:image/webp') ? webp : canvas.toDataURL('image/png');
  } finally {
    URL.revokeObjectURL(url);
  }
}
