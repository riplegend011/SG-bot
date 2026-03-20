module.exports = {
  name: 'ban',
  async execute(message, args, client, config) {
    if (!message.member.roles.cache.some(r => config.staffRoles.includes(r.id)))
      return message.reply('❌ You are Not staff');

    const user = message.mentions.members.first();
    if (!user) return message.reply('Mention user');

    await user.ban();
    message.channel.send(`🔨 Banned ${user.user.tag}`);
  }
};