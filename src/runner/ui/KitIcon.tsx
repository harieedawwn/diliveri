// Gemini UI kit images (docs/spec/ui-kit.md): the ONLY source of 2D art. 1x/2x webp from public/assets/ui, sized by height.
import type { CSSProperties } from 'react';
import { KIT, KitName } from './kitManifest';

const BASE = import.meta.env.BASE_URL;
const url = (n: KitName, two: boolean) => `${BASE}assets/ui/${n}${two ? '@2x' : ''}.webp?v=${KIT[n].v}`;

/** `size` = rendered height in CSS px; width follows the image's aspect. Decorative by default (alt=""). */
export function KitIcon({ name, size = 28, alt = '', className, style }: { name: KitName; size?: number; alt?: string; className?: string; style?: CSSProperties }) {
  const m = KIT[name];
  const w = Math.round((size * m.w) / m.h);
  return (
    <img src={url(name, false)} srcSet={`${url(name, false)} 1x, ${url(name, true)} 2x`} width={w} height={size} alt={alt}
      className={`kit-img ${className ?? ''}`} style={style} draggable={false} decoding="async" />
  );
}

/** Boot: warm and decode every kit image at the device's density so no icon pops in on first show. Resolves when all are done. */
export function preloadKit(onProgress?: (f: number) => void): Promise<void> {
  const two = (window.devicePixelRatio || 1) > 1.25, names = Object.keys(KIT) as KitName[];
  let n = 0;
  return Promise.all(names.map((k) => {
    const im = new Image(); im.decoding = 'async'; im.src = url(k, two);
    return im.decode().catch(() => undefined).then(() => onProgress?.(++n / names.length));
  })).then(() => undefined);
}
