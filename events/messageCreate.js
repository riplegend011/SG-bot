const config = require('../config/config.json');
const security = require('../handlers/security');

module.exports = {
  name: 'messageCreate',
  async execute(message, client) {
    if (message.author.bot) return;
    if (!message.guild) return;

    // Check if user is banned
    if (security.isUserBanned(message.author.id)) {
      return await message.reply({ content: '❌ You are banned from using bot commands.' }).catch(() => {});
    }

    // Security: Check for spam/suspicious activity
    const spamCheck = security.checkSpamActivity(message);
    if (spamCheck.isSpam) {
      try {
        await message.delete().catch(() => {});
        await message.channel.send(`⚠️ ${message.author}, your message was flagged: ${spamCheck.reasons.join(', ')}`).then(m => {
          setTimeout(() => m.delete().catch(() => {}), 5000);
        });
      } catch (e) {
        console.error('Error handling spam:', e);
      }
      return;
    }

    // Anti-link enforcement
    if (message.content.match(/discord\.gg\/\w+|discordapp\.com\/invite\/\w+/gi)) {
      try {
        await message.delete();
        await message.channel.send('🚫 No invite links allowed').then(m => {
          setTimeout(() => m.delete().catch(() => {}), 5000);
        });
      } catch (e) {
        console.error('Error removing invite link:', e);
      }
      return;
    }

    // Prefix Commands
    if (!message.content.startsWith(config.prefix)) return;

    const args = message.content.slice(config.prefix.length).trim().split(/ +/);
    const cmd = args.shift().toLowerCase();

    // Resolve by name or alias
    let command = client.commands.get(cmd);
    if (!command) {
      const real = client.aliases.get(cmd);
      if (real) command = client.commands.get(real);
    }

    if (command) {
      try {
        // Rate limit check
        const rateLimitCheck = security.checkCommandRateLimit(message.author, cmd);
        if (rateLimitCheck.limited) {
          return await message.reply({
              content: `⏱️ Command on cooldown. Wait ${Math.ceil(rateLimitCheck.cooldownMs / 1000)}s`,
            }).catch(() => {});
        }

        await command.execute(message, args, client, config);
      } catch (err) {
        console.error(`Error running command ${cmd}:`, err);
        message.reply('There was an error while running that command.').catch(() => {});
      }
    }
  }
};