const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('skip')
    .setDescription('Skip the current song'),
  name: 'skip',
  description: 'Skip the current song',
  aliases: [],
  async execute(context, args, client, config) {
    try {
      const guild = context?.guild;
      if (!guild) {
        return context.reply('This command must be used in a server.');
      }

      const guildId = guild.id;
      const player = activePlayersMap.get(guildId);

      if (!player) {
        return context.reply('No music is currently playing.');
      }

      player.stop();
      context.reply('⏭️ Skipped to next song.');
    } catch (e) {
      console.error('skip command error', e);
      context.reply('An error occurred while skipping the song.');
    }
  }
};