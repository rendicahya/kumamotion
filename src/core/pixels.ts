// Decodes an image and hands back its raw pixels, whole or cut into equal tiles. Used by the workers, and on the page itself where workers cannot draw.
export interface Cut { w?: number; h?: number; layers?: number; cols?: number; W?: number; H?: number; scale?: number; /** drop the unused alpha channel */ rgb?: boolean; /** only this part of the picture: left, top, width, height as shares of the whole */ part?: Part }
export type Part = [number, number, number, number]
type Pen = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D
const pen = (w: number, h: number): Pen => { if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h).getContext('2d', { willReadFrequently: true })!; const c = document.createElement('canvas'); c.width = w; c.height = h; return c.getContext('2d', { willReadFrequently: true })! }
export async function pixels(blob: Blob, o: Cut): Promise<Uint8Array<ArrayBuffer>> {
  const b = await createImageBitmap(blob, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }), P = o.part ?? [0, 0, 1, 1], X0 = Math.round(P[0] * b.width), Y0 = Math.round(P[1] * b.height), w = o.w ?? Math.round(P[2] * b.width), h = o.h ?? Math.round(P[3] * b.height), W = o.W ?? Math.round(w * (o.scale ?? 1)), H = o.H ?? Math.round(h * (o.scale ?? 1)), n = o.layers ?? 1, cols = o.cols ?? 1, k = o.rgb ? 3 : 4, out = new Uint8Array(W * H * k * n)
  // in bands: a canvas of the whole picture would need its size in memory three times over, more than some phones allow
  const S = Math.min(H, 512), g = pen(W, S); g.imageSmoothingQuality = 'high'; let q = 0
  for (let i = 0; i < n; i++) { const sx = X0 + (i % cols) * w, sy = Y0 + Math.floor(i / cols) * h
    for (let y = 0; y < H; y += S) { const m = Math.min(S, H - y); g.clearRect(0, 0, W, S); if (W === w && H === h) g.drawImage(b, sx, sy + y, w, m, 0, 0, W, m); else { g.save(); g.beginPath(); g.rect(0, 0, W, m); g.clip(); g.drawImage(b, sx, sy, w, h, 0, -y, W, H); g.restore() }
      const d = g.getImageData(0, 0, W, m).data; if (k === 4) { out.set(d, q); q += d.length } else for (let p = 0; p < d.length; p += 4) { out[q++] = d[p]; out[q++] = d[p + 1]; out[q++] = d[p + 2] } } }
  b.close(); return out
}
