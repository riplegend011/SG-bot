const { EmbedBuilder, SlashCommandBuilder } = require('discord.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('say')
    .setDescription('Send a message as an embed to the current channel')
    .addStringOption(option =>
      option
        .setName('message')
        .setDescription('The message to send')
        .setRequired(true)
    ),
  name: 'say',
  description: 'Send a message as an embed to the current channel',
  aliases: [],
  async execute(context, args, client, config) {
    try {
      const text = context?.isChatInputCommand?.() ? context.options.getString('message') : args?.join(' ').trim();
      if (!text) {
        if (context?.isChatInputCommand && context.isChatInputCommand()) {
          return context.reply({ content: 'Please provide a message to send.', flags: 64 });
        }
        return context.reply ? context.reply('Please provide a message to send.') : null;
      }

      const embed = new EmbedBuilder()
        .setDescription(text)
        .setColor(0x00AE86)
        .setTimestamp();

      if (context?.isChatInputCommand && context.isChatInputCommand()) {
        await context.reply({ embeds: [embed] });
      } else {
        const message = context;
        await message.channel.send({ embeds: [embed] });
      }
    } catch (e) {
      console.error('say command error', e);
      try {
        if (context?.isChatInputCommand && context.isChatInputCommand()) {
          await context.reply({ content: 'An error occurred while sending the message.', flags: 64 });
        } else if (context?.reply) {
          await context.reply('An error occurred while sending the message.');
        }
      } catch {}
    }
  }
};
