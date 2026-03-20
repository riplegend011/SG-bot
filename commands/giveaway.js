const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');
const fs = require('fs');
const path = require('path');

const GIVEAWAY_DB_PATH = path.join(__dirname, '../database/giveaways.json');

if (!fs.existsSync(GIVEAWAY_DB_PATH)) {
  fs.writeFileSync(GIVEAWAY_DB_PATH, JSON.stringify({}, null, 2));
}

function loadGiveaways() {
  try {
    return JSON.parse(fs.readFileSync(GIVEAWAY_DB_PATH, 'utf8'));
  } catch (e) {
    return {};
  }
}

function saveGiveaways(data) {
  fs.writeFileSync(GIVEAWAY_DB_PATH, JSON.stringify(data, null, 2));
}

function parseDuration(value) {
  const match = value.match(/^(\d+)(s|m|h|d)$/i);
  if (!match) return null;
  const amount = Number(match[1]);
  const unit = match[2].toLowerCase();
  const multipliers = { s: 1000, m: 60000, h: 3600000, d: 86400000 };
  return amount * (multipliers[unit] || 0);
}

async function endGiveaway(client, guildId, messageId) {
  const db = loadGiveaways();
  const guildData = db[guildId] || {};
  const giveaway = guildData[messageId];

  if (!giveaway || giveaway.ended) return;

  try {
    const guild = client.guilds.cache.get(guildId);
    if (!guild) return;

    const channel = guild.channels.cache.get(giveaway.channelId);
    if (!channel) return;

    const message = await channel.messages.fetch(messageId).catch(() => null);
    if (!message) return;

    const reaction = message.reactions.cache.get('🎉');
    if (!reaction) {
      await channel.send(`No one entered the giveaway for **${giveaway.prize}**. 😢`);
      giveaway.ended = true;
      saveGiveaways(db);
      return;
    }

    const users = await reaction.users.fetch();
    const entries = users.filter(u => !u.bot).map(u => u.id);
    if (entries.length === 0) {
      await channel.send(`No valid entries for **${giveaway.prize}**.`);
      giveaway.ended = true;
      saveGiveaways(db);
      return;
    }

    const winners = [];
    const winCount = Math.min(giveaway.winners, entries.length);
    for (let i = 0; i < winCount; i++) {
      const winnerIndex = Math.floor(Math.random() * entries.length);
      winners.push(entries[winnerIndex]);
      entries.splice(winnerIndex, 1);
    }

    giveaway.ended = true;
    saveGiveaways(db);

    await channel.send(`🎉 Congratulations ${winners.map(id => `<@${id}>`).join(', ')}! You won the giveaway for **${giveaway.prize}**!`);
    await message.edit({ embeds: [
      new EmbedBuilder()
        .setTitle('🎉 Giveaway Ended')
        .setDescription(`Prize: **${giveaway.prize}**\nWinners: ${winners.map(id => `<@${id}>`).join(', ')}`)
        .setColor(0x00AE86)
    ]});
  } catch (e) {
    console.error('giveaway end error:', e);
  }
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('giveaway')
    .setDescription('Create a giveaway')
    .addStringOption(option => option.setName('prize').setDescription('Prize to win').setRequired(true))
    .addStringOption(option => option.setName('duration').setDescription('Duration (10s, 5m, 1h, 1d)').setRequired(true))
    .addIntegerOption(option => option.setName('winners').setDescription('Number of winners').setRequired(true)),
  name: 'giveaway',
  description: 'Create a giveaway',
  aliases: [],

  async execute(context, args, client, config) {
    try {
      const guild = context.guild;
      if (!guild) {
        return context.reply('This command must be used in a server.');
      }

      const prize = context.options.getString('prize');
      const durationStr = context.options.getString('duration');
      const winners = context.options.getInteger('winners');

      const durationMs = parseDuration(durationStr);
      if (!durationMs || durationMs < 5000) {
        return context.reply('Invalid duration. Use 10s, 5m, 1h or 1d.');
      }

      const channelId = config.giveawayChannel || context.channel.id;
      const channel = guild.channels.cache.get(channelId);
      if (!channel) {
        return context.reply('Giveaway channel not found in config or this server.');
      }

      const embed = new EmbedBuilder()
        .setTitle('🎉 New Giveaway!')
        .setDescription(`${prize}\n\nReact with 🎉 to enter!`)
        .addFields(
          { name: 'Duration', value: durationStr, inline: true },
          { name: 'Winners', value: `${winners}`, inline: true }
        )
        .setColor(0x00AE86)
        .setTimestamp();

      const giveawayMessage = await channel.send({ embeds: [embed] });
      await giveawayMessage.react('🎉');

      const db = loadGiveaways();
      if (!db[guild.id]) db[guild.id] = {};
      db[guild.id][giveawayMessage.id] = {
        prize,
        channelId,
        guildId: guild.id,
        winners,
        endsAt: Date.now() + durationMs,
        ended: false
      };
      saveGiveaways(db);

      setTimeout(() => endGiveaway(client, guild.id, giveawayMessage.id), durationMs);

      context.reply(`Giveaway created in <#${channelId}> for **${prize}**!`);
    } catch (e) {
      console.error('giveaway command error', e);
      context.reply('Failed to create giveaway.');
    }
  }
};

module.exports.endGiveaway = endGiveaway;
