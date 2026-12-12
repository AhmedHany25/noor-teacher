/** Shrinks a picked picture so a few fit in one saved board (Firestore keeps a document under 1 MB). */
export async function imageToDataUrl(file: File, max = 1000, quality = 0.72): Promise<{ src: string; w: number; h: number }> {
  const bitmap = await createImageBitmap(file)
  const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height))
  const w = Math.round(bitmap.width * scale)
  const h = Math.round(bitmap.height * scale)
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, w, h)
  ctx.drawImage(bitmap, 0, 0, w, h)
  bitmap.close()
  return { src: canvas.toDataURL('image/jpeg', quality), w, h }
}
