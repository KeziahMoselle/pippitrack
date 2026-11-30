import getBannerColor from './bannerColor'
import { getRankColor } from './scoreFormat'
import { Score } from '../types/osu'

/**
 * "#FF66AA", "ff66aa" or "#f6a" -> "#ff66aa", anything else -> null
 */
export function parseHexColor (input: string): string | null {
  const match = input.trim().match(/^#?([0-9a-f]{3}|[0-9a-f]{6})$/i)

  if (!match) return null

  let hex = match[1].toLowerCase()

  if (hex.length === 3) {
    hex = hex.split('').map((char) => char + char).join('')
  }

  return `#${hex}`
}

/**
 * Side color of a top play embed:
 * "auto" -> dominant color of the map banner, "#hex" -> that color, else -> rank color
 */
export async function resolveEmbedColor (color: string | null, play: Score): Promise<number> {
  if (color === 'auto') {
    return (await getBannerColor(play.beatmapset.covers.list)) ?? getRankColor(play.rank)
  }

  const hex = color ? parseHexColor(color) : null

  return hex ? parseInt(hex.slice(1), 16) : getRankColor(play.rank)
}
