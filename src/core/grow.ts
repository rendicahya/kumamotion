/** Growing typed lists with an array-like push: geometry is written straight into its final format, without millions of boxed numbers. */
type Arr = Float32Array | Int8Array | Uint8Array | Uint8ClampedArray | Uint32Array
class Grow<T extends Arr> {
  length = 0; a: T
  constructor(private make: (n: number) => T, private k = 1) { this.a = make(256) }
  room(n: number) { if (this.length + n > this.a.length) { const b = this.make(Math.max(this.a.length * 2, this.length + n)); b.set(this.a.subarray(0, this.length) as never); this.a = b } }
  push(...v: number[]) { this.room(v.length); for (let i = 0; i < v.length; i++) this.a[this.length++] = v[i] * this.k }
  done(): T { return this.a.slice(0, this.length) as T }
}
export const f32 = () => new Grow(n => new Float32Array(n)), u8 = () => new Grow(n => new Uint8Array(n)), u32 = () => new Grow(n => new Uint32Array(n))
/** Colours 0…1 stored as bytes. */
export const col8 = () => new Grow(n => new Uint8ClampedArray(n), 255)
/** Unit vectors stored as signed bytes. */
export class Norm8 { length = 0; a = new Int8Array(256); room(n: number) { if (this.length + n > this.a.length) { const b = new Int8Array(Math.max(this.a.length * 2, this.length + n)); b.set(this.a.subarray(0, this.length)); this.a = b } } push(...v: number[]) { this.room(v.length); for (let i = 0; i < v.length; i++) this.a[this.length++] = Math.round(v[i] * 127) } done() { return this.a.slice(0, this.length) } }
export const bytes = (c: { done(): Uint8ClampedArray }) => { const a = c.done(); return new Uint8Array(a.buffer, a.byteOffset, a.length) }