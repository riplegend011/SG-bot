module.exports = {
  name: 'ping',
  description: 'Responds with bot latency',
  aliases: ['p'],
  async execute(context, args, client, config) {
    // support both message and interaction contexts
    try {
      if (context?.isChatInputCommand && context.isChatInputCommand()) {
        await context.reply({ content: `Pong — ${Math.round(client.ws.ping)}ms`, flags: 64 });
      } else {
        const message = context;
        await message.channel.send(`Pong — ${Math.round(client.ws.ping)}ms`);
      }
    } catch (e) {
      console.error('ping command error', e);
    }
  }
};
