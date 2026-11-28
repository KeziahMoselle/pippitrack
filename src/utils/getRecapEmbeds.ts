import { MessageEmbed, Util } from 'discord.js'
import { UpdateSummary } from '../libs/update'
import getEmoji from './getEmoji'

// Discord allows 4096 characters in an embed description
const MAX_DESCRIPTION_LENGTH = 4000
const GREEN = 6867286

interface RecapUpdate {
  type: 'first' | 'no_change' | 'update'
  summary: UpdateSummary
}

function formatNumber (value: number): string {
  return Math.round(value)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ',')
}

function getPlayerName (summary: UpdateSummary, showMode: boolean): string {
  const name = `**${Util.escapeMarkdown(summary.username)}**`
  return showMode ? `${getEmoji(summary.mode)} ${name}` : name
}

function getPlayerLine (summary: UpdateSummary, showMode: boolean): string {
  const parts = [getPlayerName(summary, showMode)]

  if (Math.abs(summary.differencePp) >= 0.01) {
    const sign = summary.differencePp > 0 ? '+' : ''
    parts.push(`\`${sign}${summary.differencePp.toFixed(2)}pp\``)
  }

  // differenceRank = previous rank - current rank
  if (summary.rank && summary.differenceRank !== 0) {
    const previousRank = summary.rank + summary.differenceRank
    parts.push(`#${formatNumber(previousRank)} → #${formatNumber(summary.rank)}`)
  }

  if (summary.newTopPlaysCount > 0) {
    const plural = summary.newTopPlaysCount > 1 ? 's' : ''
    parts.push(`${summary.newTopPlaysCount} new top play${plural}`)
  }

  return parts.join(' · ')
}

/**
 * Build a weekly recap (one line per player) instead of one embed per player.
 * Returns several embeds if the recap is too long for a single one.
 */
export function getRecapEmbeds (
  updates: RecapUpdate[],
  noChangeCount = 0
): MessageEmbed[] {
  const allUpdated = updates
    .filter((update) => update.type === 'update')
    .map((update) => update.summary)

  // Only list players who gained/lost pp or set new top plays,
  // the others (rank-only changes) are counted in the footer
  const updated = allUpdated
    .filter((summary) =>
      Math.abs(summary.differencePp) >= 0.01 || summary.newTopPlaysCount > 0
    )
    .sort((a, b) => b.differencePp - a.differencePp)

  const unchangedCount = noChangeCount + (allUpdated.length - updated.length)

  const firstUpdates = updates
    .filter((update) => update.type === 'first')
    .map((update) => update.summary)

  // Only show the mode emoji when the channel tracks several modes
  const showMode = updates.some(
    (update) => update.summary.mode !== updates[0].summary.mode
  )

  const lines: string[] = []

  if (updated.length > 0) {
    lines.push('**Changes since last update**')
    for (const summary of updated) {
      lines.push(getPlayerLine(summary, showMode))
    }
  }

  if (firstUpdates.length > 0) {
    if (lines.length > 0) lines.push('')
    lines.push('**Newly tracked**')
    for (const summary of firstUpdates) {
      lines.push(`${getPlayerName(summary, showMode)} · ${formatNumber(summary.pp)}pp`)
    }
  }

  if (lines.length === 0) {
    lines.push('No pp changes since last update.')
  }

  // Split the lines in several descriptions if needed
  const descriptions: string[] = []
  let current = ''

  for (const line of lines) {
    if (current.length + line.length + 1 > MAX_DESCRIPTION_LENGTH) {
      descriptions.push(current)
      current = ''
    }
    current += `${line}\n`
  }

  if (current) descriptions.push(current)

  return descriptions.map((description, index) => {
    const embed = new MessageEmbed()
      .setColor(GREEN)
      .setDescription(description)

    if (index === 0) {
      embed.setTitle('Weekly recap')
    }

    if (index === descriptions.length - 1) {
      if (unchangedCount > 0) {
        embed.setFooter({
          text: `${unchangedCount} player${unchangedCount > 1 ? 's' : ''} without pp changes`
        })
      }
      embed.setTimestamp()
    }

    return embed
  })
}
