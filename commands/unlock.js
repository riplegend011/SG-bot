(module.exports = {
	name: 'unlock',
	async execute(message, args, client, config) {
		if (!message.guild) return;
		if (!message.member.roles.cache.some(r => config.staffRoles.includes(r.id)))
			return message.reply('❌ You are Not staff');

		try {
			await message.channel.permissionOverwrites.edit(message.guild.roles.everyone, { SendMessages: true });
			message.channel.send('🔓 Channel unlocked.');
		} catch (err) {
			console.error(err);
			message.reply('Failed to unlock channel.');
		}
	}
});

