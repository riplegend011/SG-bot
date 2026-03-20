const { PermissionsBitField } = require('discord.js');

module.exports = {
  name: 'clear',
  description: 'Delete a number of messages (up to 100 per chunk)',
  aliases: ['purge', 'prune'],
  async execute(context, args, client, config) {
    const isInteraction = context?.isChatInputCommand && context.isChatInputCommand ? true : false;
    const channel = context.channel;
    const member = context.member;

    // permission: user must be staff role or have ManageMessages
    const isStaff = member.roles && config.staffRoles && member.roles.cache.some(r => config.staffRoles.includes(r.id));
    if (!isStaff && !(member.permissions && member.permissions.has(PermissionsBitField.Flags.ManageMessages))) {
      const msg = '❌ You need the Manage Messages permission or staff role to use this command.';
      if (isInteraction) return context.reply({ content: msg, flags: 64 });
      return context.reply(msg);
    }

    // bot permission check
    const botMember = channel.guild.members.me || await channel.guild.members.fetch(client.user.id).catch(() => null);
    if (!botMember || !botMember.permissions.has(PermissionsBitField.Flags.ManageMessages)) {
      const msg = '❌ I need the Manage Messages permission to delete messages.';
      if (isInteraction) return context.reply({ content: msg, flags: 64 });
      return context.reply(msg);
    }

    // determine amount
    let amount = 0;
    if (isInteraction) {
      try {
        amount = context.options.getInteger('amount') || 0;
      } catch (e) {
        amount = 0;
      }
    } else {
      amount = parseInt(args[0], 10);
    }

    if (!amount || isNaN(amount) || amount <= 0) {
      const msg = 'Please provide a number of messages to delete (e.g. `!clear 10`).';
      if (isInteraction) return context.reply({ content: msg, flags: 64 });
      return context.reply(msg);
    }

    // Limit total to 1000 for safety
    if (amount > 1000) amount = 1000;

    let remaining = amount;
    let deletedTotal = 0;

    try {
      while (remaining > 0) {
        const fetchLimit = Math.min(100, remaining);
        const fetched = await channel.messages.fetch({ limit: fetchLimit });
        if (!fetched || fetched.size === 0) break;

        // bulkDelete accepts Collection or number; pass collection and allowOlder
        const deleted = await channel.bulkDelete(fetched, true).catch(err => {
          console.error('bulkDelete error', err);
          return null;
        });

        if (!deleted) break;
        deletedTotal += deleted.size;
        remaining -= deleted.size;

        // If fetched fewer than requested, stop
        if (fetched.size < fetchLimit) break;
      }

      const replyText = `🧹 Deleted ${deletedTotal} message(s).`;
      if (isInteraction) return context.reply({ content: replyText, flags: 64 });
      const sent = await context.channel.send(replyText);
      setTimeout(() => sent.delete().catch(() => {}), 5000);
    } catch (err) {
      console.error('clear command error', err);
      const msg = 'An error occurred while deleting messages.';
      if (isInteraction) return context.reply({ content: msg, flags: 64 });
      return context.reply(msg);
    }
  }
};
