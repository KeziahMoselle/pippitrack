import supabase from '../libs/supabase'
import { UsersRow } from '../types/db'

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
 * Color chosen by the player with /color, or null to keep the rank color.
 * Never throws: if anything goes wrong the embed simply keeps the rank color.
 */
export async function getPlayerColor (osuId: string): Promise<number | null> {
  try {
    const { data, error } = await supabase
      .from<UsersRow>('users')
      .select('embed_color')
      .eq('osu_id', osuId)
      .not('embed_color', 'is', null)
      .limit(1)

    if (error || !data?.[0]?.embed_color) return null

    const color = parseHexColor(data[0].embed_color)
    return color ? parseInt(color.slice(1), 16) : null
  } catch {
    return null
  }
}
