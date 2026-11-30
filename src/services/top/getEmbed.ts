import { MessageEmbed, Util } from 'discord.js'
import getEmoji from '../../utils/getEmoji'
import { osuApiV2 } from '../../libs/osu'
import { Score } from '../../types/osu'
import { TrackedPlayer } from '../../types'
import {
  getModeLabel,
  getModsText,
  getSafeTitle,
  getScoreUrl
} from '../../utils/scoreFormat'
import { resolveEmbedColor } from '../../utils/playerColor'
import {
  getPlayerCustomization,
  PlayerCustomization
} from '../../utils/embedSettings'

/**
 * Author line: custom phrase (/customize) or the default one.
 * The name and the placement (#49) are always visible.
 */
function getAuthorName (play: Score, username: string, customization: PlayerCustomization): string {
  const { phrase, badge } = customization.settings
  const name = badge ? `${badge} ${username}` : username
  const crown = play.personalBestIndex === 1 ? '👑 ' : ''

  if (!phrase) {
    return play.personalBestIndex === 1
      ? `👑 New personal best for ${name}!`
      : `New top play #${play.personalBestIndex} for ${name}`
  }

  let text = phrase
    .replace(/{name}/gi, name)
    .replace(/{position}/gi, `#${play.personalBestIndex}`)
    .replace(/{pp}/gi, `${Math.round(play.pp)}`)
    .replace(/{acc}/gi, `${(play.accuracy * 100).toFixed(2)}%`)
    .replace(/{mods}/gi, getModsText(play.mods))
    .replace(/{map}/gi, play.beatmapset.title)
    .replace(/{stars}/gi, play.beatmap.difficulty_rating.toFixed(2))

  if (!/{name}/i.test(phrase)) text = `${name} · ${text}`
  if (!/{position}/i.test(phrase)) text = `${text} · #${play.personalBestIndex}`

  return `${crown}${text}`.slice(0, 256)
}

/**
 * Top play embed, following the player's /customize and /color settings.
 */
export async function buildTopPlayEmbed ({
  play,
  username,
  osuId,
  maxCombo,
  customization
}: {
  play: Score
  username: string
  osuId: string
  maxCombo: number
  customization: PlayerCustomization
}): Promise<MessageEmbed> {
  const { infos, style } = customization.settings
  const show = (info: typeof infos[number]) => infos.includes(info)

  const { count_300, count_100, count_50, count_miss } = play.statistics

  const firstLine = [
    show('grade') ? getEmoji(play.rank) : null,
    show('mods') ? `**${getModsText(play.mods)}**` : null,
    show('stars') ? `${play.beatmap.difficulty_rating.toFixed(2)}★` : null
  ].filter(Boolean)

  const secondLine = [
    show('combo') ? `x${play.max_combo}/${maxCombo}${play.perfect ? ' **FC**' : ''}` : null,
    show('hits') ? `${count_300}/${count_100}/${count_50}/${count_miss}` : null
  ].filter(Boolean)

  const description = [
    firstLine.join(' · '),
    secondLine.join(' · '),
    show('artist') ? `by ${Util.escapeMarkdown(play.beatmapset.artist)}` : null
  ].filter(Boolean).join('\n')

  const embed = new MessageEmbed()
    .setColor(await resolveEmbedColor(customization.color, play))
    .setAuthor({
      name: getAuthorName(play, username, customization),
      iconURL: play.user?.avatar_url,
      url: `https://osu.ppy.sh/users/${osuId}`
    })
    .setTitle(`${getSafeTitle(play.beatmapset.title)} [${play.beatmap.version}]`.slice(0, 256))
    .setURL(getScoreUrl(play))
    // Always shown for everyone
    .addField('PP', `**${Math.round(play.pp)}pp**`, true)
    .addField('Accuracy', `**${(play.accuracy * 100).toFixed(2)}%**`, true)
    .setFooter({ text: getModeLabel(play.mode) })

  if (description) embed.setDescription(description)
  if (show('date')) embed.setTimestamp(new Date(play.created_at))
  if (style === 'banner') embed.setImage(play.beatmapset.covers.cover)
  if (style === 'thumbnail') embed.setThumbnail(play.beatmapset.covers.list)

  return embed
}

export default async function getEmbed ({
  play,
  player
}: {
  play: Score
  player: TrackedPlayer
}): Promise<MessageEmbed> {
  const [{ max_combo }, customization] = await Promise.all([
    osuApiV2.getBeatmap({ id: play.beatmap.id }),
    getPlayerCustomization(player.osu_id)
  ])

  return buildTopPlayEmbed({
    play,
    username: player.osu_username || play.user?.username,
    osuId: player.osu_id,
    maxCombo: max_combo,
    customization
  })
}
