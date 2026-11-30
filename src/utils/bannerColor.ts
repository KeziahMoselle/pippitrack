import axios from 'axios'
import mem from 'p-memoize'

const ONE_HOUR = 60 * 60 * 1000

// jpeg-js is optional: without it (npm i jpeg-js), "auto" falls back to the rank color
let jpeg = null
try {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  jpeg = require('jpeg-js')
} catch {
  jpeg = null
}

/**
 * Most vivid dominant color of a map banner (JPEG), or null.
 * Pixels are grouped in color buckets weighted by their saturation,
 * so a pink map gives pink instead of a muddy average.
 */
async function getBannerColor (url: string): Promise<number | null> {
  if (!jpeg || !url) return null

  try {
    const { data } = await axios.get(url, {
      responseType: 'arraybuffer',
      timeout: 3000
    })

    const image = jpeg.decode(Buffer.from(data), {
      useTArray: true,
      maxMemoryUsageInMB: 64
    })

    const buckets: { [key: number]: { r: number, g: number, b: number, weight: number } } = {}

    // Sample every 4th pixel, it's more than enough
    for (let i = 0; i < image.data.length; i += 16) {
      const r = image.data[i]
      const g = image.data[i + 1]
      const b = image.data[i + 2]

      const max = Math.max(r, g, b)
      const min = Math.min(r, g, b)
      const saturation = max === 0 ? 0 : (max - min) / max
      const brightness = max / 255

      // Skip greys, near black and near white pixels
      if (saturation < 0.25 || brightness < 0.2 || (brightness > 0.95 && saturation < 0.4)) {
        continue
      }

      const key = ((r >> 5) << 6) | ((g >> 5) << 3) | (b >> 5)
      const weight = saturation * brightness

      if (!buckets[key]) buckets[key] = { r: 0, g: 0, b: 0, weight: 0 }
      buckets[key].r += r * weight
      buckets[key].g += g * weight
      buckets[key].b += b * weight
      buckets[key].weight += weight
    }

    const best = Object.keys(buckets)
      .map((key) => buckets[Number(key)])
      .sort((a, b) => b.weight - a.weight)[0]

    if (!best) return null

    const r = Math.round(best.r / best.weight)
    const g = Math.round(best.g / best.weight)
    const b = Math.round(best.b / best.weight)

    return (r << 16) | (g << 8) | b
  } catch (error) {
    console.error('getBannerColor', url, error.message)
    return null
  }
}

export default mem(getBannerColor, { maxAge: ONE_HOUR })
