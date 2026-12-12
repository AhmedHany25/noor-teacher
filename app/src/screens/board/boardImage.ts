/** Room one picture may take in a saved board (Firestore keeps a document under 1 MB). */
const MAX_CHARS = 300_000
const TRIES: [number, number][] = [
  [1000, 0.72],
  [1000, 0.55],
  [760, 0.55],
  [560, 0.5],
]

/**
 * Shrinks a picked picture so a few fit in one board: decoded once, then encoded at lower quality
 * (and smaller) only while it is still too big.
 */
export async function imageToDataUrl(file: File): Promise<{ src: string; w: number; h: number }> {
  const bitmap = await createImageBitmap(file)
  const canvas = document.createElement('canvas')
  let src = ''
  for (const [max, quality] of TRIES) {
    const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height))
    const w = Math.round(bitmap.width * scale)
    const h = Math.round(bitmap.height * scale)
    if (w !== canvas.width || h !== canvas.height) {
      canvas.width = w
      canvas.height = h
      const ctx = canvas.getContext('2d')!
      ctx.fillStyle = '#fff'
      ctx.fillRect(0, 0, w, h)
      ctx.drawImage(bitmap, 0, 0, w, h)
    }
    src = canvas.toDataURL('image/jpeg', quality)
    if (src.length <= MAX_CHARS) break
  }
  bitmap.close()
  return { src, w: canvas.width, h: canvas.height }
}
