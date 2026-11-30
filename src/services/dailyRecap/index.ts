import { CronJob } from 'cron'
import { Client, TextChannel } from 'discord.js'
import getTrackedPlayers from '../../utils/getTrackedPlayers'
import { osuApiV2 } from '../../libs/osu'
import wait from '../../utils/wait'
import { Score } from '../../types/osu'
import { DailyPlay, getDailyRecapEmbed } from '../../utils/getDailyRecapEmbed'
import { getTwitchButtonRow } from '../../utils/scoreFormat'
import supabase from '../../libs/supabase'
import { GuildRow } from '../../types/db'

// Every hour at :05, each server gets its recap at its own hour (midnight by default)
const EVERY_HOUR = '0 5 * * * *'
const DEFAULT_HOUR = 0
const OFF = -1
const ONE_DAY = 24 * 60 * 60 * 1000
const ONE_SECOND = 1000

/** Current hour in Paris, 0-23 */
function getParisHour (): number {
  const hour = new Intl.DateTimeFormat('en-GB', {
    hour: 'numeric',
    hour12: false,
    timeZone: 'Europe/Paris'
  }).format(new Date())

  // Some engines format midnight as "24"
  return Number(hour) % 24
}

/**
 * Recap hour of each server (/configure), midnight when not set.
 * If the column does not exist yet, every server keeps midnight.
 */
async function getRecapHours (): Promise<{ [guildId: string]: number }> {
  const hours = {}

  const { data, error } = await supabase
    .from<GuildRow>('guilds')
    .select('*')

  if (error || !data) return hours

  for (const guild of data) {
    if (typeof guild.daily_recap_hour === 'number') {
      hours[guild.guild_id] = guild.daily_recap_hour
    }
  }

  return hours
}

/**
 * Once a day, send a recap of all the top plays made in the last 24 hours
 * in each top plays channel, at the hour chosen by the server.
 * Nothing is stored: the best scores are fetched again (one osu! API call
 * per tracked player per day).
 */
export default function dailyRecapService (client: Client): CronJob {
  console.log('Service started : daily top plays recap')

  return new CronJob({
    cronTime: EVERY_HOUR,
    onTick: sendDailyRecaps,
    timeZone: 'Europe/Paris'
  })

  async function sendDailyRecaps () {
    console.time('dailyRecap')

    try {
      const since = new Date(Date.now() - ONE_DAY)
      const hour = getParisHour()
      const recapHours = await getRecapHours()
      const isDue = (channel: TextChannel) =>
        (recapHours[channel.guildId] ?? DEFAULT_HOUR) === hour &&
        recapHours[channel.guildId] !== OFF

      const { uniqueTrackedPlayers } = await getTrackedPlayers(client, 'track')

      const channels: {
        [channelId: string]: { channel: TextChannel, plays: DailyPlay[] }
      } = {}

      for (const player of uniqueTrackedPlayers) {
        // Only the servers whose recap is now
        const dueChannels = player.trackChannels.filter(isDue)
        if (dueChannels.length === 0) continue

        const scores: Score[] | void = await osuApiV2
          .getUserBestScores({ id: player.osu_id, mode: player.osu_mode })
          .catch((error) => console.error('dailyRecap getUserBestScores', error))

        await wait(ONE_SECOND)

        if (!scores) continue

        const todayPlays = scores.filter(
          (play) => new Date(play.created_at) >= since
        )

        if (todayPlays.length === 0) continue

        for (const channel of dueChannels) {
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
