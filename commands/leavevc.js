const { SlashCommandBuilder } = require('discord.js');
const { getVoiceConnection } = require('@discordjs/voice');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('leavevc')
    .setDescription('Leave the current voice channel'),
  name: 'leavevc',
  description: 'Leave the current voice channel',
  aliases: [],
  async execute(context, args, client, config) {
    try {
      const guildId = context?.guild?.id || context?.guildId;
      if (!guildId) {
        if (context?.isChatInputCommand && context.isChatInputCommand()) {
          return context.reply({ content: 'This command must be used in a server.', flags: 64 });
        }
        return context.reply ? context.reply('This command must be used in a server.') : null;
      }

      // Check if user is admin or owner
      const member = context?.member || context?.guild?.members.cache.get(context.user.id);
      const isAdmin = member?.permissions.has('Administrator');
      const isOwner = context.guild.ownerId === (context.user?.id || context.author?.id);
      if (!isAdmin && !isOwner) {
        const response = 'Only administrators and server owners can use this command.';
        if (context?.isChatInputCommand && context.isChatInputCommand()) {
          return context.reply({ content: response, flags: 64 });
        }
        return context.reply ? context.reply(response) : null;
      }

      const connection = getVoiceConnection(guildId);
      if (!connection) {
        const response = 'I am not in a voice channel.';
        if (context?.isChatInputCommand && context.isChatInputCommand()) {
          return context.reply({ content: response, flags: 64 });
        }
        return context.reply ? context.reply(response) : null;
      }

      connection.destroy();
      
      // Clean up stored connection
      if (client.voiceConnections) {
        client.voiceConnections.delete(guildId);
      }

      const response = 'Left the voice channel.';
      if (context?.isChatInputCommand && context.isChatInputCommand()) {
        await context.reply({ content: response, flags: 64 });
      } else {
        const message = context;
        await message.reply(response);
      }

    } catch (e) {
      console.error('leavevc command error', e);
      try {
        if (context?.isChatInputCommand && context.isChatInputCommand()) {
          await context.reply({ content: 'An error occurred while leaving the voice channel.', flags: 64 });
        } else if (context?.reply) {
          await context.reply('An error occurred while leaving the voice channel.');
        }
      } catch {}
    }
  }
};