const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');
const fs = require('fs');
const path = require('path');

const INVITES_DB_PATH = path.join(__dirname, '../database/invites.json');

// Ensure invites database exists
if (!fs.existsSync(INVITES_DB_PATH)) {
  fs.writeFileSync(INVITES_DB_PATH, JSON.stringify({}, null, 2));
}

function loadInvites() {
  try {
    return JSON.parse(fs.readFileSync(INVITES_DB_PATH, 'utf8'));
  } catch (e) {
    return {};
  }
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('invites')
    .setDescription('Check your invite statistics')
    .addUserOption(option =>
      option.setName('user')
        .setDescription('User to check invites for (leave empty for yourself)')
        .setRequired(false)),
  name: 'invites',
  description: 'Check your invite statistics',
  aliases: [],
  async execute(context, args, client, config) {
    try {
      const guild = context?.guild;
      if (!guild) {
        return context.reply('This command must be used in a server.');
      }

      const targetUser = context?.options?.getUser('user') || context?.author || context?.user;
      if (!targetUser) {
        return context.reply('Could not find user.');
      }

      const invites = loadInvites();
      const guildId = guild.id;
      const userId = targetUser.id;

      const userInvites = invites[guildId]?.[userId] || { total: 0, valid: 0, fake: 0, left: 0 };

      const embed = new EmbedBuilder()
        .setTitle('📊 Invite Statistics')
        .setDescription(`Invite stats for ${targetUser}`)
        .addFields(
          { name: 'Total Invites', value: `${userInvites.total}`, inline: true },
          { name: 'Valid Joins', value: `${userInvites.valid}`, inline: true },
          { name: 'Fake/Left', value: `${userInvites.left}`, inline: true }
        )
        .setColor(0x00AE86)
        .setTimestamp();

      context.reply({ embeds: [embed] });
    } catch (e) {
      console.error('invites command error', e);
      context.reply('An error occurred while fetching invite statistics.');
    }
  }
};