const fs = require('fs');
const dbPath = './database/db.json';

module.exports = {
	name: 'warnings',
	async execute(message, args, client, config) {
		if (!message.guild) return;

		const user = message.mentions.users.first() || message.author;

		let db = { warnings: {} };
		try {
			db = JSON.parse(fs.readFileSync(dbPath, 'utf8'));
		} catch (e) {}

		const list = db.warnings[user.id] || [];
		if (list.length === 0) return message.channel.send(`${user.tag} has no warnings.`);

		const lines = list.map((w, i) => `${i + 1}. ${w.reason} — by <@${w.moderator}>`);
		message.channel.send(`Warnings for ${user.tag}:\n${lines.join('\n')}`);
	}
};

