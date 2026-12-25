/** The most a teacher's picture keeps on its longest side: sharp on a phone and on Zoom, small enough to sync. */
const MAX_SIDE = 1024

/** A picture file from the phone, made small (WebP, or JPEG where WebP can't be written) as a data URL. */
export async function picToDataUrl(file: File, maxSide = MAX_SIDE): Promise<string> {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => {
    throw new Error('ماعرفتش أفتح الصورة دي. جرّب صورة تانية.')
  })
  const scale = Math.min(1, maxSide / Math.max(bmp.width, bmp.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bmp.width * scale)
  canvas.height = Math.round(bmp.height * scale)
  const g = canvas.getContext('2d')!
  g.imageSmoothingQuality = 'high'
  g.drawImage(bmp, 0, 0, canvas.width, canvas.height)
  bmp.close()
  const webp = canvas.toDataURL('image/webp', 0.8)
  return webp.startsWith('data:image/webp') ? webp : canvas.toDataURL('image/jpeg', 0.82)
}

/** About how many bytes a data URL takes when saved. */
export const dataUrlBytes = (s: string) => s.length
