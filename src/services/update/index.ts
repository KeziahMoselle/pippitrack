import { CronJob } from 'cron'
import getTrackedPlayers from '../../utils/getTrackedPlayers'
import wait from '../../utils/wait'
import {
  maxUsersUpdatedSimultaneously,
  maxRequestsBeforeSleep,
  maxIndividualUpdatesPerChannel
} from '../../config'
import { Client, MessageEmbed, TextChannel } from 'discord.js'
import { TrackedPlayer } from '../../types'
import { update, UpdateSummary } from '../../libs/update'
import { getRecapEmbeds } from '../../utils/getRecapEmbeds'
import { getTwitchButtonRow } from '../../utils/scoreFormat'

const EVERY_WEEK = '0 0 0 * * 6'
const FIVE_SECONDS = 5 * 1000

export default function updateService (client: Client): CronJob {
  console.log('Service started : update players every week')

  const job = new CronJob({
    cronTime: EVERY_WEEK,
    onTick: massUpdatePlayers,
    timeZone: 'Europe/Paris',
    runOnInit: process.env.NODE_ENV === 'development'
  })

  async function massUpdatePlayers () {
    try {
      console.time('massUpdatePlayers')

      const { uniqueTrackedPlayers, count } = await getTrackedPlayers(
        client,
        'updates'
      )
      console.log(`Update service: ${count} players to update`)

      let batchNumber = 0
      let updatedPlayers = 0
      const allUpdates: Update[] = []

      // Update all the players
      while (uniqueTrackedPlayers.length > 0) {
        if (updatedPlayers >= maxRequestsBeforeSleep) {
          // wait to avoid too many requests
          await wait(FIVE_SECONDS)
          updatedPlayers = 0
        }

        const batchOfPlayers = uniqueTrackedPlayers.splice(
          0,
          maxUsersUpdatedSimultaneously
        )
        console.log(
          `batch n°${batchNumber}`,
          `${batchOfPlayers.length} players to update in this batch.`
        )

        const fetches = batchOfPlayers.map((player) => updatePlayer(player))

        // Batch updates of players
        const results = await Promise.allSettled(fetches)
        const updates = results
          .filter(result => result.status === 'fulfilled')
          // @ts-expect-error allSettled typing is weird
          .map(result => result.value)

        allUpdates.push(...updates.filter(Boolean))

        batchNumber++
        updatedPlayers += batchOfPlayers.length
      }

      console.log(
        `Update service: Total batch ${batchNumber} (${maxUsersUpdatedSimultaneously} users per batch) => ${
          batchNumber * maxUsersUpdatedSimultaneously
        } players updated`
      )

      // Send everything at the end so each channel gets one recap
      await sendUpdates(allUpdates)
    } catch (error) {
      console.error('massUpdatePlayers error :', error)
    } finally {
      console.timeEnd('massUpdatePlayers')
    }
  }

  return job
}

async function updatePlayer (player: TrackedPlayer) {
  const { type, embed, summary } = await update({
    id: player.osu_id,
    selectedMode: player.osu_mode
  })

  // Shown when the channel gets individual embeds (the recap lists them itself)
  if (summary?.milestones.length > 0) {
    embed.addField('🏆 Milestone', `${summary.username} ${summary.milestones.join(' and ')}`)
  }

  return {
    player,
    embed,
    type,
    summary
  }
}

/**
 * Group updates by channel, then send either the individual embeds
 * (small servers) or a single recap (big servers, avoids spamming the channel).
 */
async function sendUpdates (updates: Update[]) {
  const channels: {
    [channelId: string]: { channel: TextChannel, updates: Update[] }
  } = {}

  for (const update of updates) {
    if (!update) continue

    for (const channel of update.player.updatesChannels) {
      if (!channels[channel.id]) {
        channels[channel.id] = { channel, updates: [] }
      }
      channels[channel.id].updates.push(update)
    }
  }

  for (const channelId of Object.keys(channels)) {
    const { channel, updates: channelUpdates } = channels[channelId]
    const withChanges = channelUpdates.filter(
      (update) => update.type !== 'no_change'
    )
    const noChangeCount = channelUpdates.length - withChanges.length

    if (withChanges.length === 0) {
      console.log(`No changes to send in #${channel.name}`)
      continue
    }

    try {
      if (withChanges.length <= maxIndividualUpdatesPerChannel) {
        for (const update of withChanges) {
          await channel.send({ embeds: [update.embed] })
          console.info(`${update.player.osu_username} in #${channel.name}`)
        }
      } else {
        const embeds = getRecapEmbeds(withChanges, noChangeCount)

        for (let index = 0; index < embeds.length; index++) {
          const isLast = index === embeds.length - 1
          await channel.send({
            embeds: [embeds[index]],
            components: isLast ? [getTwitchButtonRow()] : []
          })
        }
        console.info(`Recap of ${withChanges.length} players in #${channel.name}`)
      }
    } catch (error) {
      if (error.code === 50001) {
        console.error(`channel not found #${channel.name} [guild:${channel.guildId}]`)
        continue
      }

      console.error('sendUpdates: ', error)
    }
  }
}

interface Update {
  player: TrackedPlayer
  embed: MessageEmbed
  type: 'first' | 'no_change' | 'update'
  summary: UpdateSummary
}
