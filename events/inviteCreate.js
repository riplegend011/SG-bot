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
  name: Events.InviteCreate,
  async execute(invite) {
    try {
      const invites = loadInvites();
      const guildId = invite.guild.id;
      const inviterId = invite.inviter.id;

      if (!invites[guildId]) {
        invites[guildId] = {};
      }
      if (!invites[guildId][inviterId]) {
        invites[guildId][inviterId] = { total: 0, valid: 0, fake: 0, left: 0 };
      }

      // Note: We can't track uses here as invite.uses might not be accurate
      // We'll track in guildMemberAdd instead

      saveInvites(invites);
    } catch (e) {
      console.error('Invite create tracking error:', e);
    }
  }
};