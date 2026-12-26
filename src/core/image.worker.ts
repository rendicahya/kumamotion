// Off the main thread: decodes an image and hands back its raw pixels, whole or cut into equal tiles.
export interface Cut { w?: number; h?: number; layers?: number; cols?: number; W?: number; H?: number; /** drop the unused alpha channel */ rgb?: boolean }
onmessage = async (e: MessageEvent<{ id: number; blob: Blob; o: Cut }>) => {
  const { id, blob, o } = e.data
  try {
    const b = await createImageBitmap(blob, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }), w = o.w ?? b.width, h = o.h ?? b.height, W = o.W ?? w, H = o.H ?? h, n = o.layers ?? 1, cols = o.cols ?? 1, data = new Uint8Array(W * H * 4 * n)
    for (let i = 0; i < n; i++) { const g = new OffscreenCanvas(W, H).getContext('2d', { willReadFrequently: true })!; g.imageSmoothingQuality = 'high'; g.drawImage(b, (i % cols) * w, Math.floor(i / cols) * h, w, h, 0, 0, W, H); data.set(g.getImageData(0, 0, W, H).data, i * W * H * 4) }
    b.close(); let out = data; if (o.rgb) { out = new Uint8Array(W * H * n * 3); for (let i = 0, k = 0; k < out.length; i += 4, k += 3) { out[k] = data[i]; out[k + 1] = data[i + 1]; out[k + 2] = data[i + 2] } }
    postMessage({ id, data: out }, { transfer: [out.buffer] })
  } catch (x) { postMessage({ id, err: x instanceof Error ? x.message : String(x) }) }
}
