import supabase from '../libs/supabase'
import { UsersRow } from '../types/db'

/**
 * Infos a player can show or hide on their top plays (/customize).
 * The placement (#49), the map, the pp and the accuracy are always shown.
 */
export const INFO_OPTIONS = [
  { value: 'grade', label: 'Rank', description: 'A, S, SS… emoji' },
  { value: 'mods', label: 'Mods', description: '+HDDT' },
  { value: 'stars', label: 'Star rating', description: '6.25★' },
  { value: 'combo', label: 'Combo', description: 'x872/2681 and FC' },
  { value: 'hits', label: 'Hits', description: '300 / 100 / 50 / miss' },
  { value: 'artist', label: 'Artist', description: 'by Artist' },
  { value: 'date', label: 'Date', description: 'When the score was set' }
] as const

export type InfoKey = typeof INFO_OPTIONS[number]['value']

export const DEFAULT_INFOS: InfoKey[] = ['grade', 'mods', 'stars', 'combo', 'hits', 'date']

export const STYLE_OPTIONS = [
  { value: 'banner', label: 'Big banner', description: 'Map banner under the score' },
  { value: 'thumbnail', label: 'Small thumbnail', description: 'Small map image on the side' },
  { value: 'none', label: 'No image', description: 'Text only, the most compact' }
] as const

export type EmbedStyle = typeof STYLE_OPTIONS[number]['value']

export interface EmbedSettings {
  infos?: InfoKey[]
  style?: EmbedStyle
  // e.g. "{name} just farmed {pp}pp"
  phrase?: string | null
  // A single emoji shown next to the name
  badge?: string | null
}

// Settings with every value filled (see normalizeSettings)
export interface FullEmbedSettings {
  infos: InfoKey[]
  style: EmbedStyle
  phrase: string | null
  badge: string | null
}

export interface PlayerCustomization {
  // "#ff66aa", "auto" (banner color) or null (rank color)
  color: string | null
  settings: FullEmbedSettings
}

export const PHRASE_MAX_LENGTH = 80

export const PHRASE_VARIABLES = ['{name}', '{position}', '{pp}', '{acc}', '{mods}', '{map}', '{stars}']

/** Fill the missing values with the defaults and drop unknown ones */
export function normalizeSettings (raw?: EmbedSettings | null): FullEmbedSettings {
  const validInfos = INFO_OPTIONS.map((option) => option.value as InfoKey)
  const validStyles = STYLE_OPTIONS.map((option) => option.value as EmbedStyle)

  return {
    infos: Array.isArray(raw?.infos)
      ? raw.infos.filter((info) => validInfos.includes(info))
      : DEFAULT_INFOS,
    style: validStyles.includes(raw?.style) ? raw.style : 'banner',
    phrase: typeof raw?.phrase === 'string' && raw.phrase.trim()
      ? raw.phrase.trim().slice(0, PHRASE_MAX_LENGTH)
      : null,
    badge: typeof raw?.badge === 'string' && raw.badge ? raw.badge : null
  }
}

// One emoji (with its skin tone / ZWJ parts). Custom Discord emojis are not
// rendered in the embed author line, so only standard emojis are accepted.
const EMOJI_REGEX = /^(?=.*(?:\p{Extended_Pictographic}|\p{Regional_Indicator}))(?:\p{Extended_Pictographic}|\p{Emoji_Component})+$/u

export function parseBadge (input: string): string | null {
  const badge = input.trim()

  if (!badge || badge.length > 16 || !EMOJI_REGEX.test(badge)) return null

  return badge
}

/**
 * Settings + color of the player, from the linked Discord account(s).
 * Never throws: defaults are returned if anything goes wrong
 * (e.g. the embed_settings column does not exist yet).
 */
export async function getPlayerCustomization (osuId: string): Promise<PlayerCustomization> {
  const fallback = { color: null, settings: normalizeSettings(null) }

  try {
    const { data, error } = await supabase
      .from<UsersRow>('users')
      .select('*')
      .eq('osu_id', osuId)
      .limit(5)

    if (error || !data?.length) return fallback

    const row = data.find((user) => user.embed_settings || user.embed_color) ?? data[0]

    return {
      color: row.embed_color ?? null,
      settings: normalizeSettings(row.embed_settings)
    }
  } catch {
    return fallback
  }
}
