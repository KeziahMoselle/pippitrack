import { SlashCommandBuilder } from '@discordjs/builders'
import {
  CommandInteraction,
  InteractionReplyOptions,
  MessageActionRow,
  MessageEmbed,
  MessageSelectMenu,
  SelectMenuInteraction
} from 'discord.js'
import supabase from '../libs/supabase'
import { osuApiV2 } from '../libs/osu'
import { BaseDiscordCommand } from '../types'
import { UsersRow } from '../types/db'
import { Score } from '../types/osu'
import { buildTopPlayEmbed } from '../services/top/getEmbed'
import {
  EmbedSettings,
  INFO_OPTIONS,
  normalizeSettings,
  parseBadge,
  PHRASE_MAX_LENGTH,
  PHRASE_VARIABLES,
  STYLE_OPTIONS
} from '../utils/embedSettings'

const RED = 14504273
const TEN_MINUTES = 10 * 60 * 1000

interface Preview {
  play: Score
  maxCombo: number
  at: number
}

// Latest top play of each user, to avoid calling the osu! API on every click
const previews = new Map<string, Preview>()

export default class CustomizeCommand implements BaseDiscordCommand {
  data = new SlashCommandBuilder()
    .setName('customize')
    .setDescription('Customize your top plays embeds (infos, style, phrase, badge)')
    .addStringOption((option) =>
      option.setName('phrase')
        .setDescription('Title of your top plays, e.g. "{name} just farmed {pp}pp" ("reset" to remove)')
    )
    .addStringOption((option) =>
      option.setName('badge')
        .setDescription('An emoji next to your name, e.g. 🍰 ("reset" to remove)')
    )

  async getLinkedUser (discordId: string): Promise<UsersRow | null> {
    const { data } = await supabase
      .from<UsersRow>('users')
      .select('*')
      .eq('discord_id', discordId)
      .maybeSingle()

    return data ?? null
  }

  async saveSettings (discordId: string, settings: EmbedSettings): Promise<boolean> {
    const { error } = await supabase
      .from<UsersRow>('users')
      .update({ embed_settings: settings })
      .eq('discord_id', discordId)

    if (error) console.error('/customize save error', error)

    return !error
  }

  async getPreview (discordId: string, user: UsersRow): Promise<Preview | null> {
    const cached = previews.get(discordId)
    if (cached && Date.now() - cached.at < TEN_MINUTES) return cached

    const scores: Score[] = await osuApiV2.getUserBestScores({
      id: user.osu_id,
      mode: user.mode
    })

    if (!scores?.length) return null

    // Latest top play, with its placement in the top
    const index = scores.reduce(
      (latest, play, i) =>
        new Date(play.created_at) > new Date(scores[latest].created_at) ? i : latest,
      0
    )
    const play = { ...scores[index], personalBestIndex: index + 1 }
    const { max_combo } = await osuApiV2.getBeatmap({ id: play.beatmap.id })

    const preview = { play, maxCombo: max_combo, at: Date.now() }
    previews.set(discordId, preview)

    return preview
  }

  async getPanel (discordId: string, user: UsersRow): Promise<InteractionReplyOptions> {
    const settings = normalizeSettings(user.embed_settings)
    const preview = await this.getPreview(discordId, user)

    const embeds: MessageEmbed[] = []

    if (preview) {
      embeds.push(await buildTopPlayEmbed({
        play: preview.play,
        username: preview.play.user?.username ?? 'You',
        osuId: user.osu_id,
        maxCombo: preview.maxCombo,
        customization: { color: user.embed_color ?? null, settings }
      }))
    }

    embeds.push(
      new MessageEmbed()
        .setColor(6867286)
        .setDescription(
          'Choose what to show on your top plays, changes are saved right away.\n' +
          '**Always shown:** placement, map, PP, accuracy.\n\n' +
          `**Phrase:** ${settings.phrase ? `\`${settings.phrase}\`` : 'default'} · ` +
          `**Badge:** ${settings.badge ?? 'none'}\n` +
          '`/customize phrase:` and `badge:` to change them · `/color` for the color (hex or `auto`)\n' +
          `Phrase variables: ${PHRASE_VARIABLES.join(' ')}`
        )
    )

    const infosMenu = new MessageSelectMenu()
      .setCustomId('customize-infos')
      .setPlaceholder('Infos to show')
      .setMinValues(0)
      .setMaxValues(INFO_OPTIONS.length)
      .addOptions(INFO_OPTIONS.map((option) => ({
        label: option.label,
        value: option.value,
        description: option.description,
        default: settings.infos.includes(option.value)
      })))

    const styleMenu = new MessageSelectMenu()
      .setCustomId('customize-style')
      .setPlaceholder('Style')
      .addOptions(STYLE_OPTIONS.map((option) => ({
        label: option.label,
        value: option.value,
        description: option.description,
        default: settings.style === option.value
      })))

    return {
      content: preview ? '**Preview with your latest top play**' : null,
      embeds,
      components: [
        new MessageActionRow().addComponents(infosMenu),
        new MessageActionRow().addComponents(styleMenu)
      ],
      ephemeral: true
    }
  }

  async run (interaction: CommandInteraction): Promise<void> {
    const user = await this.getLinkedUser(interaction.user.id)

    if (!user) {
      const embed = new MessageEmbed()
        .setDescription('Link your osu! account first with `/link yourUsername`.')
        .setColor(RED)

      await interaction.reply({ embeds: [embed], ephemeral: true })
      return
    }

    const phraseInput = interaction.options.getString('phrase')?.trim()
    const badgeInput = interaction.options.getString('badge')?.trim()
    const settings = normalizeSettings(user.embed_settings)

    if (phraseInput) {
      if (phraseInput.length > PHRASE_MAX_LENGTH) {
        await interaction.reply({
          content: `Your phrase is too long (${PHRASE_MAX_LENGTH} characters max).`,
          ephemeral: true
        })
        return
      }

      settings.phrase = phraseInput.toLowerCase() === 'reset' ? null : phraseInput
    }

    if (badgeInput) {
      const badge = badgeInput.toLowerCase() === 'reset' ? null : parseBadge(badgeInput)

      if (badgeInput.toLowerCase() !== 'reset' && !badge) {
        await interaction.reply({
          content: 'The badge must be one standard emoji, like 🍰 (server emojis can\'t be shown in this spot).',
          ephemeral: true
        })
        return
      }

      settings.badge = badge
    }

    if (phraseInput || badgeInput) {
      const saved = await this.saveSettings(interaction.user.id, settings)

      if (!saved) {
        await interaction.reply({
          content: 'Could not save your settings, try again later.',
          ephemeral: true
        })
        return
      }

      user.embed_settings = settings
    }

    await interaction.deferReply({ ephemeral: true })
    const panel = await this.getPanel(interaction.user.id, user)
    await interaction.editReply(panel)
  }

  async handleSelect (interaction: SelectMenuInteraction): Promise<void> {
    const user = await this.getLinkedUser(interaction.user.id)

    if (!user) {
      await interaction.reply({ content: 'Link your osu! account first with `/link`.', ephemeral: true })
      return
    }

    const settings = normalizeSettings(user.embed_settings)

    if (interaction.customId === 'customize-infos') {
      settings.infos = normalizeSettings({ infos: interaction.values as EmbedSettings['infos'] }).infos
    }

    if (interaction.customId === 'customize-style') {
      settings.style = normalizeSettings({ style: interaction.values[0] as EmbedSettings['style'] }).style
    }

    await interaction.deferUpdate()

    try {
      const saved = await this.saveSettings(interaction.user.id, settings)

      if (!saved) {
        await interaction.followUp({ content: 'Could not save your settings, try again later.', ephemeral: true })
        return
      }

      user.embed_settings = settings
      const panel = await this.getPanel(interaction.user.id, user)
      await interaction.editReply(panel)
    } catch (error) {
      console.error('/customize select error', error)
      await interaction.followUp({ content: 'Sorry, there was an error.', ephemeral: true })
    }
  }
}
