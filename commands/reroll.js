const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');
const fs = require('fs');
const path = require('path');

const GIVEAWAYS_DB_PATH = path.join(__dirname, '../database/giveaways.json');

// Ensure giveaways database exists
if (!fs.existsSync(GIVEAWAYS_DB_PATH)) {
  fs.writeFileSync(GIVEAWAYS_DB_PATH, JSON.stringify({}, null, 2));
}

function loadGiveaways() {
  try {
    return JSON.parse(fs.readFileSync(GIVEAWAYS_DB_PATH, 'utf8'));
  } catch (e) {
    return {};
  }
}

function saveGiveaways(data) {
  fs.writeFileSync(GIVEAWAYS_DB_PATH, JSON.stringify(data, null, 2));
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('reroll')
    .setDescription('Reroll giveaway winners')
    .addStringOption(option =>
      option.setName('message_id')
        .setDescription('The message ID of the giveaway to reroll')
        .setRequired(true)),
  name: 'reroll',
  description: 'Reroll giveaway winners',
  aliases: [],
  async execute(context, args, client, config) {
    try {
      const guild = context?.guild;
      if (!guild) {
        return context.reply('This command must be used in a server.');
      }

      // Check permissions
      if (!context?.member?.permissions?.has('ManageMessages')) {
        return context.reply('You need Manage Messages permission to reroll giveaways.');
      }

      const messageId = context?.options?.getString('message_id') || args[0];
      if (!messageId) {
        return context.reply('Please provide the message ID of the giveaway.');
      }

      const giveaways = loadGiveaways();
      const giveaway = giveaways[guild.id]?.[messageId];

      if (!giveaway) {
        return context.reply('Giveaway not found or already ended.');
      }

      const channel = guild.channels.cache.get(giveaway.channelId);
      if (!channel) {
        return context.reply('Giveaway channel not found.');
      }

      const message = await channel.messages.fetch(messageId).catch(() => null);
      if (!message) {
        return context.reply('Giveaway message not found.');
      }

      const reaction = message.reactions.cache.get('🎉');
      if (!reaction) {
        return context.reply('No reactions found on the giveaway message.');
      }

      const users = await reaction.users.fetch();
      const participants = users.filter(user => !user.bot);

      if (participants.size === 0) {
        return context.reply('No valid participants for the giveaway.');
      }

      const winners = [];
      const participantArray = Array.from(participants.values());

      for (let i = 0; i < Math.min(giveaway.winners, participantArray.length); i++) {
        const winner = participantArray[Math.floor(Math.random() * participantArray.length)];
        winners.push(winner);
        participantArray.splice(participantArray.indexOf(winner), 1);
      }

      const winnerMentions = winners.map(w => w.toString()).join(', ');

      const rerollEmbed = new EmbedBuilder()
        .setTitle('🎉 GIVEAWAY REROLLED 🎉')
        .setDescription(`**Prize:** ${giveaway.prize}\n**New Winner(s):** ${winnerMentions}`)
        .setColor(0xFFFF00)
        .setTimestamp();

      await channel.send({ content: `${winnerMentions} Congratulations! You won **${giveaway.prize}** (rerolled)!`, embeds: [rerollEmbed] });

      context.reply('Giveaway rerolled successfully!');
    } catch (e) {
      console.error('reroll command error', e);
      context.reply('An error occurred while rerolling the giveaway.');
    }
  }
};