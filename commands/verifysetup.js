const { ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder } = require('discord.js');

module.exports = {
	name: 'verifysetup',
	description: 'Create a verification message with a button',
	aliases: ['vsetup'],
	async execute(message, args, client, config) {
		// Allow message or interaction contexts
		const isInteraction = message?.isChatInputCommand && message.isChatInputCommand();
		const ctx = message;

		// Determine member and guild
		const member = isInteraction ? message.member : message.member;
		    if (!member) return ctx.reply ? ctx.reply({ content: 'No member context.', flags: 64 }) : null;

		    if (!member.roles.cache.some(r => config.staffRoles.includes(r.id))) {
			    return ctx.reply ? ctx.reply({ content: '❌ You are Not staff', flags: 64 }) : message.reply('❌ You are Not staff');
		    }

		const channelId = args[0] || config.verifyChannel || (message.channel && message.channel.id);
		let targetChannel = message.guild.channels.cache.get(channelId);
		if (!targetChannel) targetChannel = message.channel;

		const embed = new EmbedBuilder()
			.setTitle('Server Verification')
			.setDescription('Click the button below to get verified and access the server.')
			.setColor(0x00AE86);

		const button = new ButtonBuilder()
			.setCustomId('verify-button')
			.setLabel('Verify')
			.setStyle(ButtonStyle.Primary);

		const row = new ActionRowBuilder().addComponents(button);

		try {
			await targetChannel.send({ embeds: [embed], components: [row] });
			if (ctx.reply) {
				await ctx.reply({ content: `Verification message sent to ${targetChannel}`, flags: 64 });
			} else {
				await message.channel.send(`✅ Verification message sent to ${targetChannel}`);
			}
		} catch (err) {
			console.error('verifysetup error', err);
			if (ctx.reply) return ctx.reply({ content: 'Failed to send verify message.', flags: 64 });
			return message.channel.send('Failed to send verify message.');
		}
	}
};

