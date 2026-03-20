(module.exports = {
	name: 'lockdown',
	async execute(message, args, client, config) {
		if (!message.guild) return;
		if (!message.member.roles.cache.some(r => config.staffRoles.includes(r.id)))
			return message.reply('❌ You are Not staff');

		try {
			await message.channel.permissionOverwrites.edit(message.guild.roles.everyone, { SendMessages: false });
			message.channel.send('🔒 Channel locked down.');
		} catch (err) {
			console.error(err);
			message.reply('Failed to lock channel.');
		}
	}
});

