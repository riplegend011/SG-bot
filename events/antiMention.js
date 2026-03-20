module.exports = {
	name: 'messageCreate',
	async execute(message, client, config) {
		if (message.author.bot) return;

		// Block @everyone or role pings from non-staff
		if (message.mentions.everyone) {
			if (!message.member.roles.cache.some(r => config.staffRoles.includes(r.id))) {
				try {
					await message.delete();
					message.channel.send('🚫 No mass mentions allowed').then(m => setTimeout(() => m.delete(), 5000));
				} catch (e) {}
			}
		}
	}
};

