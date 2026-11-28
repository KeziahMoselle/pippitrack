import { MessageEmbed, Util } from 'discord.js'
import getEmoji from '../../utils/getEmoji'
import { osuApiV2 } from '../../libs/osu'
import { Score } from '../../types/osu'
import { TrackedPlayer } from '../../types'
import {
  getModeLabel,
  getModsText,
  getRankColor,
  getSafeTitle,
  getScoreUrl
} from '../../utils/scoreFormat'
import { getPlayerColor } from '../../utils/playerColor'

export default async function getEmbed ({
  play,
  player
}: {
  play: Score
  player: TrackedPlayer
}): Promise<MessageEmbed> {
  const [{ max_combo }, playerColor] = await Promise.all([
    osuApiV2.getBeatmap({ id: play.beatmap.id }),
    // Color chosen by the player with /color, rank color otherwise
    getPlayerColor(player.osu_id)
  ])

  const isPersonalBest = play.personalBestIndex === 1
  const username = player.osu_username || play.user?.username

  const authorName = isPersonalBest
    ? `👑 New personal best for ${username}!`
    : `New top play #${play.personalBestIndex} for ${username}`

  const title = `${getSafeTitle(play.beatmapset.title)} [${play.beatmap.version}]`

  const { count_300, count_100, count_50, count_miss } = play.statistics

  const description =
    `${getEmoji(play.rank)} **${Math.round(play.pp)}pp** · ` +
    `${(play.accuracy * 100).toFixed(2)}% · ` +
    `**${getModsText(play.mods)}** · ${play.beatmap.difficulty_rating}★\n` +
    `x${play.max_combo}/${max_combo} · ${count_300}/${count_100}/${count_50}/${count_miss}` +
    `${play.perfect ? ' · **FC**' : ''}\n` +
    `by ${Util.escapeMarkdown(play.beatmapset.artist)}`

  const embed = new MessageEmbed()
    .setColor(playerColor ?? getRankColor(play.rank))
    .setAuthor({
      name: authorName,
      iconURL: play.user?.avatar_url,
      url: `https://osu.ppy.sh/users/${player.osu_id}`
    })
    .setTitle(title.slice(0, 256))
    .setURL(getScoreUrl(play))
    .setDescription(description)
    .setImage(play.beatmapset.covers.cover)
    .setFooter({ text: getModeLabel(play.mode) })
    .setTimestamp(new Date(play.created_at))

  return embed
}
