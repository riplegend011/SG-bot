const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('pause')
    .setDescription('Pause the current song'),
  name: 'pause',
  description: 'Pause the current song',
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

      player.pause();
      context.reply('⏸️ Music paused.');
    } catch (e) {
      console.error('pause command error', e);
      context.reply('An error occurred while pausing the music.');
    }
  }
};