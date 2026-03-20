const { Events } = require('discord.js');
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

function saveInvites(data) {
  fs.writeFileSync(INVITES_DB_PATH, JSON.stringify(data, null, 2));
}

module.exports = {
  name: Events.GuildMemberRemove,
  async execute(member) {
    try {
      const invites = loadInvites();
      const guildId = member.guild.id;

      if (!invites[guildId]) return;

      // Find who invited this member (we'll need to track this in guildMemberAdd)
      // For now, just log the leave
      const logChannelId = member.guild.client.config?.inviteTrackerChannel;
      if (logChannelId) {
        const logChannel = member.guild.channels.cache.get(logChannelId);
        if (logChannel) {
          await logChannel.send(`👋 **${member.user.tag}** left the server.`);
        }
      }
    } catch (e) {
      console.error('Member leave tracking error:', e);
    }
  }
};