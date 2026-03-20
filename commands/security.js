const { SlashCommandBuilder, PermissionsBitField, EmbedBuilder } = require('discord.js');
const security = require('../handlers/security');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('security')
    .setDescription('Server security management')
    .addSubcommand(sub =>
      sub
        .setName('lockdown')
        .setDescription('Lock or unlock the entire server')
        .addStringOption(opt => opt
          .setName('action')
          .setDescription('Lock or unlock the server')
          .addChoices(
            { name: 'Lock', value: 'lock' },
            { name: 'Unlock', value: 'unlock' }
          )
          .setRequired(true)
        )
    )
    .addSubcommand(sub =>
      sub
        .setName('suspicious')
        .setDescription('View suspicious users in the server')
    )
    .addSubcommand(sub =>
      sub
        .setName('ban-user')
        .setDescription('Ban user from using bot commands')
        .addUserOption(opt => opt
          .setName('user')
          .setDescription('User to ban')
          .setRequired(true)
        )
        .addStringOption(opt => opt
          .setName('reason')
          .setDescription('Reason for ban')
          .setRequired(false)
        )
    )
    .addSubcommand(sub =>
      sub
        .setName('unban-user')
        .setDescription('Unban user from using bot commands')
        .addUserOption(opt => opt
          .setName('user')
          .setDescription('User to unban')
          .setRequired(true)
        )
    )
    .addSubcommand(sub =>
      sub
        .setName('stats')
        .setDescription('View security statistics')
    ),

  name: 'security',
  description: 'Server security management',
  aliases: ['sec'],

  async execute(context, args, client, config) {
    try {
      // Check if user is admin or owner
      const member = context?.member || context?.guild?.members.cache.get(context.author?.id || context.user?.id);
      if (!member) {
        return context.reply({ content: 'Member not found.', flags: 64 }).catch(() => {});
      }

      const isAdmin = member.permissions.has(PermissionsBitField.Flags.Administrator);
      const isOwner = context.guild.ownerId === member.id;

      if (!isAdmin && !isOwner) {
        return context.reply({
          content: '❌ Only administrators and server owners can use this command.',
          flags: 64,
        }).catch(() => {});
      }

      const subcommand = context.options?.getSubcommand?.() || args[0];

      switch (subcommand) {
        case 'lockdown': {
          const action = context.options?.getString?.('action') || args[1];
          const enable = action === 'lock';

          await context.deferReply({ flags: 64 });

          const result = await security.lockdownMode(context.guild, enable);

          const embed = new EmbedBuilder()
            .setTitle(`Server ${enable ? 'LOCKED' : 'UNLOCKED'}`)
            .setDescription(`${result.lockedCount} channels affected`)
            .setColor(enable ? 0xFF0000 : 0x00FF00)
            .setTimestamp();

          return context.editReply({ embeds: [embed] }).catch(() => {});
        }

        case 'suspicious': {
          const suspiciousUsers = security.getSuspiciousUsers(context.guild);

          if (suspiciousUsers.length === 0) {
            const embed = new EmbedBuilder()
              .setTitle('✅ No Suspicious Activity')
              .setDescription('No suspicious users detected in the last hour.')
              .setColor(0x00FF00)
              .setTimestamp();

            return context.reply({ embeds: [embed], flags: 64 }).catch(() => {});
          }

          const embed = new EmbedBuilder()
            .setTitle('⚠️ Suspicious Users')
            .setColor(0xFF9900)
            .setTimestamp();

          let description = '';
          for (const user of suspiciousUsers.slice(0, 10)) {
            const userData = await context.guild.members.fetch(user.userId).catch(() => null);
            const username = userData?.user?.username || 'Unknown User';
            description += `👤 **${username}** (${user.userId})\n└─ Activities: ${user.suspiciousActivityCount}\n\n`;
          }

          embed.setDescription(description || 'No suspicious users found.');

          return context.reply({ embeds: [embed], flags: 64 }).catch(() => {});
        }

        case 'ban-user': {
          const user = context.options?.getUser?.('user') || null;
          const reason = context.options?.getString?.('reason') || 'No reason provided';

          if (!user) {
            return context.reply({ content: 'User not found.', flags: 64 }).catch(() => {});
          }

          await security.banUser(user.id, reason, context.guild);

          const embed = new EmbedBuilder()
            .setTitle('🚫 User Banned')
            .addFields(
              { name: 'User', value: user.username, inline: true },
              { name: 'Reason', value: reason, inline: true }
            )
            .setColor(0xFF0000)
            .setTimestamp();

          return context.reply({ embeds: [embed], flags: 64 }).catch(() => {});
        }

        case 'unban-user': {
          const user = context.options?.getUser?.('user') || null;

          if (!user) {
            return context.reply({ content: 'User not found.', flags: 64 }).catch(() => {});
          }

          await security.unbanUser(user.id, context.guild);

          const embed = new EmbedBuilder()
            .setTitle('✅ User Unbanned')
            .addFields({ name: 'User', value: user.username })
            .setColor(0x00FF00)
            .setTimestamp();

          return context.reply({ embeds: [embed], flags: 64 }).catch(() => {});
        }

        case 'stats': {
          const stats = security.getSecurityStats();

          const embed = new EmbedBuilder()
            .setTitle('🛡️ Security Statistics')
            .addFields(
              { name: 'Suspicious Activities', value: stats.suspiciousActivitiesCount.toString(), inline: true },
              { name: 'Banned Users', value: stats.bannedUsersCount.toString(), inline: true },
              { name: 'Raid Status', value: stats.raidInProgress ? '🚨 IN PROGRESS' : '✅ Clear', inline: true },
              { name: 'Locked Channels', value: stats.lockedChannelsCount.toString(), inline: true }
            )
            .setColor(0x0099FF)
            .setTimestamp();

          if (stats.recentActivities.length > 0) {
            embed.addFields({
              name: 'Recent Suspicious Activities',
              value: stats.recentActivities
                .slice(-5)
                .map(a => `• **${a.type}**: ${a.reason} (${a.user})`)
                .join('\n'),
            });
          }

          return context.reply({ embeds: [embed], flags: 64 }).catch(() => {});
        }

        default: {
          return context.reply({
            content: 'Invalid subcommand. Use: `lockdown`, `suspicious`, `ban-user`, `unban-user`, or `stats`',
            flags: 64,
          }).catch(() => {});
        }
      }
    } catch (e) {
      console.error('Security command error:', e);
      context.reply({
        content: 'An error occurred while executing the security command.',
        flags: 64,
      }).catch(() => {});
    }
  },
};
