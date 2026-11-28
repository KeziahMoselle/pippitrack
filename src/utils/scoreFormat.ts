import { MessageActionRow, MessageButton } from 'discord.js'
import { twitchExtensionUrl } from '../config'

// Side bar color of the embeds, by score rank
export const RANK_COLORS = {
  xh: 0xd9e4ec, // SS silver
  sh: 0xd9e4ec, // S silver
  x: 0xffcc22, // SS
  s: 0xffcc22, // S
  a: 0x88da20,
  b: 0x3da9f5,
  c: 0xb57bff,
  d: 0xff5a5a,
  f: 0x7a7a7a
}

const MODE_LABELS = {
  osu: 'osu!standard',
  taiko: 'osu!taiko',
  fruits: 'osu!catch',
  mania: 'osu!mania'
}

export function getRankColor (rank: string): number {
  return RANK_COLORS[rank?.toLowerCase()] ?? RANK_COLORS.a
}

export function getModeLabel (mode: string): string {
  return MODE_LABELS[mode] ?? mode
}

export function getScoreUrl (play: { id: number, mode: string }): string {
  return `https://osu.ppy.sh/scores/${play.mode}/${play.id}`
}

export function getModsText (mods: string[] = []): string {
  return mods.length > 0 ? `+${mods.join('')}` : 'NM'
}

/** Brackets in a map title would break the markdown link */
export function getSafeTitle (title: string): string {
  return title.replace(/\[/g, '(').replace(/]/g, ')')
}

export function formatNumber (value: number): string {
  return Math.round(value)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ',')
}

/** Discreet link to the osu!scores Twitch extension, used under the recaps */
export function getTwitchButtonRow (): MessageActionRow {
  return new MessageActionRow().addComponents(
    new MessageButton()
      .setStyle('LINK')
      .setLabel('osu!scores on Twitch')
      .setURL(twitchExtensionUrl)
  )
}
