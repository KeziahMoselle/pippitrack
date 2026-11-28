import { CronJob } from 'cron'
import { Client, TextChannel } from 'discord.js'
import getTrackedPlayers from '../../utils/getTrackedPlayers'
import { osuApiV2 } from '../../libs/osu'
import wait from '../../utils/wait'
import { Score } from '../../types/osu'
import { DailyPlay, getDailyRecapEmbed } from '../../utils/getDailyRecapEmbed'
import { getTwitchButtonRow } from '../../utils/scoreFormat'

// Every day at 00:05, after the day is over
const EVERY_DAY = '0 5 0 * * *'
const ONE_DAY = 24 * 60 * 60 * 1000
const ONE_SECOND = 1000

/**
 * Once a day, send a recap of all the top plays made in the last 24 hours
 * in each top plays channel. Nothing is stored: the best scores are fetched
 * again (one osu! API call per tracked player per day).
 */
export default function dailyRecapService (client: Client): CronJob {
  console.log('Service started : daily top plays recap')

  return new CronJob({
    cronTime: EVERY_DAY,
    onTick: sendDailyRecaps,
    timeZone: 'Europe/Paris'
  })

  async function sendDailyRecaps () {
    console.time('dailyRecap')

    try {
      const since = new Date(Date.now() - ONE_DAY)
      const { uniqueTrackedPlayers } = await getTrackedPlayers(client, 'track')

      const channels: {
        [channelId: string]: { channel: TextChannel, plays: DailyPlay[] }
      } = {}

      for (const player of uniqueTrackedPlayers) {
        const scores: Score[] | void = await osuApiV2
          .getUserBestScores({ id: player.osu_id, mode: player.osu_mode })
          .catch((error) => console.error('dailyRecap getUserBestScores', error))

        await wait(ONE_SECOND)

        if (!scores) continue

        const todayPlays = scores.filter(
          (play) => new Date(play.created_at) >= since
        )

        if (todayPlays.length === 0) continue

        for (const channel of player.trackChannels) {
          if (!channels[channel.id]) {
            channels[channel.id] = { channel, plays: [] }
          }

          for (const play of todayPlays) {
            channels[channel.id].plays.push({
              username: player.osu_username || play.user?.username,
              play
            })
          }
        }
      }

      for (const channelId of Object.keys(channels)) {
        const { channel, plays } = channels[channelId]

        try {
          await channel.send({
            embeds: [getDailyRecapEmbed(plays)],
            components: [getTwitchButtonRow()]
          })
          console.info(`Daily recap of ${plays.length} plays in #${channel.name}`)
        } catch (error) {
          console.error(`dailyRecap: could not send in #${channel.name} [guild:${channel.guildId}]`, error.message)
        }
      }
    } catch (error) {
      console.error('dailyRecap error', error)
    } finally {
      console.timeEnd('dailyRecap')
    }
  }
}
