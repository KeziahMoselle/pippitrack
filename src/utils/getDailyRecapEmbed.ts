import { MessageEmbed, Util } from 'discord.js'
import { Score } from '../types/osu'
import getEmoji from './getEmoji'
import {
  getModsText,
  getRankColor,
  getSafeTitle,
  getScoreUrl
} from './scoreFormat'

const MAX_LINES = 15
const PODIUM = ['🥇', '🥈', '🥉']

export interface DailyPlay {
  username: string
  play: Score
}

/**
 * One embed listing the top plays of the day in a channel, best pp first.
 */
export function getDailyRecapEmbed (dailyPlays: DailyPlay[]): MessageEmbed {
  const sorted = [...dailyPlays].sort((a, b) => b.play.pp - a.play.pp)
  const shown = sorted.slice(0, MAX_LINES)
  const players = new Set(dailyPlays.map(({ username }) => username))

  const lines = shown.map(({ username, play }, index) => {
    const prefix = PODIUM[index] ?? `\`${index + 1}.\``
    const map = `[${getSafeTitle(play.beatmapset.title)}](${getScoreUrl(play)}) \`[${play.beatmap.version}]\``
    const mods = play.mods.length > 0 ? ` **${getModsText(play.mods)}**` : ''

    return (
      `${prefix} **${Math.round(play.pp)}pp** · **${Util.escapeMarkdown(username)}** — ` +
      `${map}${mods} ${getEmoji(play.rank)} ${(play.accuracy * 100).toFixed(2)}%`
    )
  })

  // Leave a blank line after the podium
  if (lines.length > PODIUM.length) {
    lines.splice(PODIUM.length, 0, '')
  }

  if (sorted.length > shown.length) {
    lines.push(`*+${sorted.length - shown.length} more top plays*`)
  }

  const best = sorted[0]

  return new MessageEmbed()
    .setTitle('Top plays of the day')
    .setColor(getRankColor(best.play.rank))
    .setThumbnail(best.play.beatmapset.covers.list)
    .setDescription(lines.join('\n').slice(0, 4096))
    .setFooter({
      text: `${sorted.length} top play${sorted.length > 1 ? 's' : ''} by ${players.size} player${players.size > 1 ? 's' : ''}`
    })
    .setTimestamp()
}
