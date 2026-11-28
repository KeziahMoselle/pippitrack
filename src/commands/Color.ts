import { SlashCommandBuilder } from '@discordjs/builders'
import { CommandInteraction, MessageEmbed } from 'discord.js'
import supabase from '../libs/supabase'
import { BaseDiscordCommand } from '../types'
import { UsersRow } from '../types/db'
import { parseHexColor } from '../utils/playerColor'

const RED = 14504273

export default class ColorCommand implements BaseDiscordCommand {
  data = new SlashCommandBuilder()
    .setName('color')
    .setDescription('Choose the color of your top plays embeds')
    .addStringOption((option) =>
      option.setName('hex')
        .setDescription('A hex color like #ff66aa (leave empty to go back to rank colors)')
    )

  async run (interaction: CommandInteraction): Promise<void> {
    const input = interaction.options.getString('hex')?.trim()
    const color = input ? parseHexColor(input) : null

    if (input && !color) {
      const embed = new MessageEmbed()
        .setDescription(`\`${input}\` is not a valid hex color. Try something like \`#ff66aa\`.`)
        .setColor(RED)

      await interaction.reply({ embeds: [embed], ephemeral: true })
      return
    }

    // The color is saved on the linked osu! account (see /link)
    const { data: linkedUser } = await supabase
      .from<UsersRow>('users')
      .select('osu_id')
      .eq('discord_id', interaction.user.id)
      .maybeSingle()

    if (!linkedUser) {
      const embed = new MessageEmbed()
        .setDescription('Link your osu! account first with `/link yourUsername`.')
        .setColor(RED)

      await interaction.reply({ embeds: [embed], ephemeral: true })
      return
    }

    const { error } = await supabase
      .from<UsersRow>('users')
      .update({ embed_color: color })
      .eq('discord_id', interaction.user.id)

    if (error) {
      console.error('/color error', error)
      await interaction.reply({
        content: 'Could not save your color, try again later.',
        ephemeral: true
      })
      return
    }

    const embed = new MessageEmbed()
      .setTitle(color ? `Your top plays will now be ${color}` : 'Your top plays are back to rank colors')
      .setColor(color ? parseInt(color.slice(1), 16) : 6867286)

    await interaction.reply({ embeds: [embed], ephemeral: true })
  }
}
