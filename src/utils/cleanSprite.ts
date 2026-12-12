import { useEffect, useState } from 'react';

const spriteCache = new Map<string, string>();

/**
 * Removes baked-in checkerboard backgrounds from attached Spider-Man PNGs
 * using edge-seeded BFS flood-fill so interior white elements (e.g. eye lenses)
 * remain untouched.
 */
function stripCheckerboardFromImage(src: string): Promise<string> {
  if (!src) return Promise.resolve('');
  if (spriteCache.has(src)) {
    return Promise.resolve(spriteCache.get(src)!);
  }

  return new Promise((resolve) => {
    const img = new Image();
    if (/^https?:\/\//i.test(src)) {
      img.crossOrigin = 'anonymous';
    }
    img.onload = () => {
      try {
        const maxDim = 720;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));

        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(src);
          return;
        }

        ctx.drawImage(img, 0, 0, w, h);
        const imageData = ctx.getImageData(0, 0, w, h);
        const data = imageData.data;

        const isNeutralBg = (idx: number) => {
          const r = data[idx];
          const g = data[idx + 1];
          const b = data[idx + 2];
          const a = data[idx + 3];
          if (a < 20) return true;
          const max = Math.max(r, g, b);
          const min = Math.min(r, g, b);
          const sat = max - min;
          // Checkerboard tiles are light/medium gray or pure white with near-zero saturation
          return sat <= 24 && min >= 150;
        };

        const visited = new Uint8Array(w * h);
        const queue = new Int32Array(w * h);
        let head = 0;
        let tail = 0;

        const trySeed = (x: number, y: number) => {
          const p = y * w + x;
          if (visited[p]) return;
          const idx = p * 4;
          if (isNeutralBg(idx)) {
            visited[p] = 1;
            queue[tail++] = p;
          }
        };

        // Seed from all 4 outer edges + top third border
        for (let x = 0; x < w; x++) {
          trySeed(x, 0);
          trySeed(x, h - 1);
        }
        for (let y = 0; y < h; y++) {
          trySeed(0, y);
          trySeed(w - 1, y);
        }

        while (head < tail) {
          const p = queue[head++];
          const x = p % w;
          const y = (p - x) / w;
          const idx = p * 4;
          data[idx + 3] = 0;

          if (x > 0) trySeed(x - 1, y);
          if (x < w - 1) trySeed(x + 1, y);
          if (y > 0) trySeed(x, y - 1);
          if (y < h - 1) trySeed(x, y + 1);
        }

        // Soft 1px fringe cleanup on pixels bordering cleared background
        for (let y = 1; y < h - 1; y++) {
          for (let x = 1; x < w - 1; x++) {
            const p = y * w + x;
            if (visited[p]) continue;
            const hasClearedNeighbor =
              visited[p - 1] || visited[p + 1] || visited[p - w] || visited[p + w];
            if (!hasClearedNeighbor) continue;
            const idx = p * 4;
            const r = data[idx];
            const g = data[idx + 1];
            const b = data[idx + 2];
            const max = Math.max(r, g, b);
            const min = Math.min(r, g, b);
            if (max - min <= 34 && min >= 135) {
              data[idx + 3] = Math.min(data[idx + 3], 64);
            }
          }
        }

        ctx.putImageData(imageData, 0, 0);
        const out = canvas.toDataURL('image/png');
        spriteCache.set(src, out);
        resolve(out);
      } catch {
        resolve(src);
      }
    };
    img.onerror = () => resolve(src);
    img.src = src;
  });
}

export function useCleanSprite(src: string): string {
  const [cleanUrl, setCleanUrl] = useState<string>(() => spriteCache.get(src) ?? src);

  useEffect(() => {
    let active = true;
    stripCheckerboardFromImage(src).then((result) => {
      if (active) setCleanUrl(result);
    });
    return () => {
      active = false;
    };
  }, [src]);

  return cleanUrl;
}
