module.exports = {
  name: 'help',
  description: 'List available commands',
  aliases: ['h'],
  async execute(context, args, client, config) {
    try {
      const unique = new Map();
      for (const [name, cmd] of client.commands) {
        // ensure one entry per command canonical name
        if (!unique.has(cmd.name)) unique.set(cmd.name, cmd);
      }
      const lines = [];
      for (const [name, cmd] of unique) {
        const aliasInfo = cmd.aliases && cmd.aliases.length ? ` (aliases: ${cmd.aliases.join(', ')})` : '';
        lines.push(`- ${cmd.name}: ${cmd.description || 'No description'}${aliasInfo}`);
      }

      const out = `Available commands:\n${lines.join('\n')}`;

      if (context?.isChatInputCommand && context.isChatInputCommand()) {
        await context.reply({ content: out, flags: 64 });
      } else {
        await context.channel.send(out);
      }
    } catch (e) {
      console.error('help command error', e);
    }
  }
};
