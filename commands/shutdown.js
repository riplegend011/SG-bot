const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('shutdown')
    .setDescription('Shutdown the bot (Admin only)')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator),
  name: 'shutdown',
  description: 'Shutdown the bot (Admin only)',
  aliases: [],
  async execute(context, args, client, config) {
    try {
      const isSlashCommand = context?.isChatInputCommand?.();
      if (isSlashCommand && !context.deferred && !context.replied) {
        await context.deferReply({ flags: 64 }).catch(() => {});
      }

      const reply = async (message, opts = {}) => {
        if (isSlashCommand) {
          return context.editReply(Object.assign({ content: message }, opts)).catch(() => {});
        }
        if (context?.reply) return context.reply(message).catch(() => {});
        return;
      };

      // Check if user has admin permissions
      const member = context?.member;
      if (!member?.permissions?.has(PermissionFlagsBits.Administrator)) {
        return reply('You do not have permission to use this command.', { flags: 64 });
      }

      await reply('Shutting down the bot...', { flags: 64 });

      // Log shutdown
      console.log('Bot shutdown initiated by:', member.user.tag);

      // Destroy the client connection
      setTimeout(() => {
        client.destroy();
        process.exit(0);
      }, 1000); // Small delay to allow the reply to send

    } catch (e) {
      console.error('shutdown command error', e);
      try {
        await reply('An error occurred while shutting down.', { flags: 64 });
      } catch {}
    }
  }
};