const { SlashCommandBuilder } = require('discord.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('guildid')
    .setDescription('Get the current guild/server ID'),
  name: 'guildid',
  description: 'Get the current guild/server ID',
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

      const response = `Guild ID: \`${guildId}\``;

      if (context?.isChatInputCommand && context.isChatInputCommand()) {
        await context.reply({ content: response, flags: 64 });
      } else {
        const message = context;
        await message.reply(response);
      }
    } catch (e) {
      console.error('guildid command error', e);
      try {
        if (context?.isChatInputCommand && context.isChatInputCommand()) {
          await context.reply({ content: 'An error occurred.', flags: 64 });
        } else if (context?.reply) {
          await context.reply('An error occurred.');
        }
      } catch {}
    }
  }
};