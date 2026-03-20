const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('stop')
    .setDescription('Stop the music and clear the queue'),
  name: 'stop',
  description: 'Stop the music and clear the queue',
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
      queues.delete(guildId);
      activePlayersMap.delete(guildId);
      currentSongs.delete(guildId);
      context.reply('⏹️ Music stopped and queue cleared.');
    } catch (e) {
      console.error('stop command error', e);
      context.reply('An error occurred while stopping the music.');
    }
  }
};