/**
 * Dev-time icon generation (no dependencies): writes public/icon-{192,512}.png
 * and apple-touch-icon.png with a simple line-chart glyph on dark background.
 * PNG encoding via node:zlib deflate of raw RGBA scanlines.
 * Run once: pnpm tsx scripts/generate-icons.ts (outputs are committed).
 */
import { deflateSync } from "node:zlib"
import { writeFileSync } from "node:fs"

function crc32(buf: Uint8Array): number {
  let c: number
  const table: number[] = []
  for (let n = 0; n < 256; n++) {
    c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    table[n] = c >>> 0
  }
  let crc = 0xffffffff
  for (const b of buf) crc = table[(crc ^ b) & 0xff] ^ (crc >>> 8)
  return (crc ^ 0xffffffff) >>> 0
}

function chunk(type: string, data: Uint8Array): Uint8Array {
  const len = new Uint8Array(4)
  new DataView(len.buffer).setUint32(0, data.length)
  const typeBytes = new TextEncoder().encode(type)
  const body = new Uint8Array(typeBytes.length + data.length)
  body.set(typeBytes)
  body.set(data, typeBytes.length)
  const crc = new Uint8Array(4)
  new DataView(crc.buffer).setUint32(0, crc32(body))
  const out = new Uint8Array(4 + body.length + 4)
  out.set(len)
  out.set(body, 4)
  out.set(crc, 4 + body.length)
  return out
}

function encodePng(width: number, height: number, rgba: Uint8Array): Buffer {
  const sig = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])
  const ihdr = new Uint8Array(13)
  const dv = new DataView(ihdr.buffer)
  dv.setUint32(0, width)
  dv.setUint32(4, height)
  ihdr[8] = 8 // bit depth
  ihdr[9] = 6 // color type RGBA
  // scanlines with filter byte 0
  const raw = new Uint8Array(height * (1 + width * 4))
  for (let y = 0; y < height; y++) {
    raw[y * (1 + width * 4)] = 0
    raw.set(rgba.subarray(y * width * 4, (y + 1) * width * 4), y * (1 + width * 4) + 1)
  }
  const idat = deflateSync(raw)
  return Buffer.concat([
    sig,
    chunk("IHDR", ihdr),
    chunk("IDAT", new Uint8Array(idat)),
    chunk("IEND", new Uint8Array(0)),
  ])
}

/** Draw the icon at any size: dark rounded square, sky-blue rising line, dot. */
function draw(size: number): Uint8Array {
  const px = new Uint8Array(size * size * 4)
  const bg = [10, 10, 11] // #0a0a0b
  const line = [56, 189, 248] // sky-400
  const grid = [39, 39, 42]
  const radius = size * 0.18

  const set = (x: number, y: number, [r, g, b]: number[], a = 255) => {
    if (x < 0 || y < 0 || x >= size || y >= size) return
    const i = (y * size + x) * 4
    px[i] = r
    px[i + 1] = g
    px[i + 2] = b
    px[i + 3] = a
  }

  // rounded-rect background (transparent corners for maskable-safe look)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = Math.max(radius - x, x - (size - 1 - radius), 0)
      const dy = Math.max(radius - y, y - (size - 1 - radius), 0)
      if (Math.hypot(dx, dy) <= radius) set(x, y, bg)
      else if (dx === 0 || dy === 0) set(x, y, bg)
    }
  }
  // subtle grid lines
  for (const f of [0.35, 0.55, 0.75]) {
    const y = Math.round(size * f)
    for (let x = Math.round(size * 0.16); x < size * 0.84; x++) set(x, y, grid)
  }
  // rising polyline through chart points
  const pts = [
    [0.18, 0.72],
    [0.36, 0.58],
    [0.5, 0.64],
    [0.68, 0.4],
    [0.82, 0.28],
  ].map(([fx, fy]) => [fx * size, fy * size])
  const thick = Math.max(2, Math.round(size * 0.045))
  for (let s = 0; s < pts.length - 1; s++) {
    const [x0, y0] = pts[s]
    const [x1, y1] = pts[s + 1]
    const steps = Math.ceil(Math.hypot(x1 - x0, y1 - y0))
    for (let i = 0; i <= steps; i++) {
      const x = x0 + ((x1 - x0) * i) / steps
      const y = y0 + ((y1 - y0) * i) / steps
      for (let oy = -thick; oy <= thick; oy++)
        for (let ox = -thick; ox <= thick; ox++)
          if (ox * ox + oy * oy <= thick * thick)
            set(Math.round(x + ox), Math.round(y + oy), line)
    }
  }
  // endpoint dot
  const [ex, ey] = pts[pts.length - 1]
  const dot = Math.max(3, Math.round(size * 0.07))
  for (let oy = -dot; oy <= dot; oy++)
    for (let ox = -dot; ox <= dot; ox++)
      if (ox * ox + oy * oy <= dot * dot)
        set(Math.round(ex + ox), Math.round(ey + oy), [250, 250, 250])
  return px
}

for (const [file, size] of [
  ["public/icon-192.png", 192],
  ["public/icon-512.png", 512],
  ["public/apple-touch-icon.png", 180],
] as const) {
  writeFileSync(file, encodePng(size, size, draw(size)))
  console.log("wrote", file)
}
