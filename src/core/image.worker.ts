// Off the main thread: decodes images into raw pixels.
import { pixels, type Cut } from './pixels'
onmessage = async (e: MessageEvent<{ id: number; blob: Blob; o: Cut }>) => {
  const { id, blob, o } = e.data
  try { const data = await pixels(blob, o); postMessage({ id, data }, { transfer: [data.buffer] }) } catch (x) { postMessage({ id, err: x instanceof Error ? x.message : String(x) }) }
}
