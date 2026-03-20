const { SlashCommandBuilder } = require('discord.js');
const { joinVoiceChannel, createAudioPlayer, createAudioResource, AudioPlayerStatus } = require('@discordjs/voice');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('joinvc')
    .setDescription('Join the voice channel you are in'),
  name: 'joinvc',
  description: 'Join the voice channel you are in',
  aliases: [],
  async execute(context, args, client, config) {
    try {
      const isSlash = context?.isChatInputCommand?.();
      if (isSlash && !context.deferred && !context.replied) {
        await context.deferReply({ flags: 64 }).catch(() => {});
      }

      const member = context?.member || context?.guild?.members.cache.get(context?.author?.id);
      if (!member) {
        const response = 'Member not found.';
        if (isSlash) return context.editReply({ content: response }).catch(() => {});
        return context.reply ? context.reply(response) : null;
      }

      // Check if user is admin or owner
      const isAdmin = member.permissions.has('Administrator');
      const isOwner = context.guild.ownerId === member.id;
      if (!isAdmin && !isOwner) {
        const response = 'Only administrators and server owners can use this command.';
        if (isSlash) return context.editReply({ content: response }).catch(() => {});
        return context.reply ? context.reply(response) : null;
      }

      const voiceChannel = member.voice.channel;
      if (!voiceChannel) {
        const response = 'You must be in a voice channel to use this command.';
        if (isSlash) return context.editReply({ content: response }).catch(() => {});
        return context.reply ? context.reply(response) : null;
      }

      // Check bot permissions
      const botMember = voiceChannel.guild.members.me;
      if (!botMember.permissionsIn(voiceChannel).has('Connect') || !botMember.permissionsIn(voiceChannel).has('Speak')) {
        const response = 'I need Connect and Speak permissions in this voice channel.';
        if (isSlash) return context.editReply({ content: response }).catch(() => {});
        return context.reply ? context.reply(response) : null;
      }

      // Join the voice channel
      const connection = joinVoiceChannel({
        channelId: voiceChannel.id,
        guildId: voiceChannel.guild.id,
        adapterCreator: voiceChannel.guild.voiceAdapterCreator,
      });

      const response = `Joined voice channel: ${voiceChannel.name}`;
      if (isSlash) {
        await context.editReply({ content: response }).catch(() => {});
      } else {
        const message = context;
        await message.reply(response).catch(() => {});
      }

      // Optional: Set up audio player for future use
      const player = createAudioPlayer();
      connection.subscribe(player);

      // Store connection for later use (you can add this to client or a Map)
      if (!client.voiceConnections) client.voiceConnections = new Map();
      client.voiceConnections.set(voiceChannel.guild.id, { connection, player });

    } catch (e) {
      console.error('joinvc command error', e);
      try {
        const response = 'An error occurred while joining the voice channel.';
        if (isSlash) {
          await context.editReply({ content: response }).catch(() => {});
        } else if (context?.reply) {
          await context.reply(response).catch(() => {});
        }
      } catch {}
    }
  }
};