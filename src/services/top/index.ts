import { CronJob } from "cron";
import getTrackedPlayers from "../../utils/getTrackedPlayers";
import { Client, MessageActionRow, MessageButton, MessageEmbed } from "discord.js";
import getNewTopPlays from "./getNewTopPlays";
import updatePlayerState from "./updatePlayerState";
import wait from "../../utils/wait";
import getEmbed from "./getEmbed";
import { osuApiV2 } from "../../libs/osu";
import { Score } from "../../types/osu";
import { getScoreUrl } from "../../utils/scoreFormat";

// Discord allows up to 10 embeds in a single message
const MAX_EMBEDS_PER_MESSAGE = 10;

function getScoreButtons(play: Score): MessageActionRow {
  return new MessageActionRow().addComponents(
    new MessageButton().setStyle("LINK").setLabel("Score").setURL(getScoreUrl(play)),
    new MessageButton().setStyle("LINK").setLabel("Beatmap").setURL(play.beatmap.url)
  );
}

const EVERY_5_MINUTES = "*/5 * * * *";

export default function update(client: Client): CronJob {
  console.log("Service started : top plays");

  const job = new CronJob({
    cronTime: EVERY_5_MINUTES,
    onTick: diffTopPlays,
    timeZone: "Europe/Paris",
    runOnInit: process.env.NODE_ENV === "development",
  });

  async function diffTopPlays() {
    try {
      console.time("diffTopPlays");

      const trackedPlayers = await getTrackedPlayers(client, "track");

      console.log(
        `Top plays tracking service: ${trackedPlayers.uniqueTrackedPlayers.length} players to compare.`
      );

      for (const player of trackedPlayers.uniqueTrackedPlayers) {
        // Get the new top plays from a player
        const newScores = await osuApiV2
          .getUserBestScores({
            id: player.osu_id,
            mode: player.osu_mode,
          })
          .catch((error) => {
            console.error("diffTopPlays, getUserBestScores error", error);
          });

        if (!newScores) {
          continue;
        }

        const newPlays = await getNewTopPlays(player, newScores);

        if (newPlays.length === 0) {
          continue;
        }

        // Build the embeds once, then send them grouped in as few messages
        // as possible (a player farming several top plays won't spam the channel)
        const embeds: MessageEmbed[] = [];
        for (const play of newPlays) {
          embeds.push(await getEmbed({ play, player }));
        }

        for (let i = 0; i < embeds.length; i += MAX_EMBEDS_PER_MESSAGE) {
          const chunk = embeds.slice(i, i + MAX_EMBEDS_PER_MESSAGE);
          // Link buttons only make sense when the message has a single score
          const components =
            embeds.length === 1 ? [getScoreButtons(newPlays[0])] : [];

          // Send the embeds for each tracked channel linked to this player
          for (const channel of player.trackChannels) {
            channel
              .send({ embeds: chunk, components })
              .catch((err) => console.error(err));

            console.log(
              `Sent ${chunk.length} new top play(s) from ${player.osu_username} to #${channel.name}`
            );
          }
        }

        // New personal bests (#1) are also highlighted in the servers' PB channel
        const personalBestIndex = newPlays.findIndex(
          (play) => play.personalBestIndex === 1
        );

        if (personalBestIndex !== -1) {
          for (const channel of player.pbChannels ?? []) {
            // Already sent there if it's also the top plays channel
            if (player.trackChannels.some((c) => c.id === channel.id)) continue;

            channel
              .send({
                embeds: [embeds[personalBestIndex]],
                components: [getScoreButtons(newPlays[personalBestIndex])],
              })
              .catch((err) => console.error(err));
          }
        }

        // Update the state of the player because we just checked its profile
        updatePlayerState(player);

        await wait(2000);
      }
    } catch (error) {
      console.error("diffTopPlays", error);
    } finally {
      console.timeEnd("diffTopPlays");
    }
  }

  return job;
}
