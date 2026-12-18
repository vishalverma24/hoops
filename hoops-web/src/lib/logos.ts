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
];

/** The tournament's logo: the one the Admin picked, else a built-in one matching its name, else none. */
export function tournamentLogo(t: Pick<Tournament, 'name' | 'logo'>): string | null {
  if (t.logo) return t.logo;
  return BY_NAME.find(([re]) => re.test(t.name))?.[1] ?? null;
}

/** Shrinks an uploaded image to a square of at most `size` px (centred crop) and returns it as a WebP data URL. */
export async function logoFromFile(file: File, size = 256): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = () => reject(new Error("That file isn't an image we can read"));
      i.src = url;
    });
    const side = Math.min(img.naturalWidth, img.naturalHeight);
    const out = Math.min(size, side);
    const canvas = document.createElement('canvas');
    canvas.width = out;
    canvas.height = out;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error("This browser can't resize images");
    ctx.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, out, out);
    const webp = canvas.toDataURL('image/webp', 0.85);
    return webp.startsWith('data:image/webp') ? webp : canvas.toDataURL('image/png');
  } finally {
    URL.revokeObjectURL(url);
  }
}
