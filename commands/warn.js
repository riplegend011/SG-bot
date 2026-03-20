const fs = require('fs');
const dbPath = './database/db.json';

module.exports = {
	name: 'warn',
	async execute(message, args, client, config) {
		if (!message.guild) return;
		if (!message.member.roles.cache.some(r => config.staffRoles.includes(r.id)))
			return message.reply('❌ You are Not staff');

		const user = message.mentions.users.first();
		if (!user) return message.reply('Please mention a user to warn.');

		const reason = args.slice(1).join(' ') || 'No reason provided';

		let db = { warnings: {} };
		try {
			db = JSON.parse(fs.readFileSync(dbPath, 'utf8'));
		} catch (e) {}

		const id = user.id;
		db.warnings[id] = db.warnings[id] || [];
		db.warnings[id].push({ moderator: message.author.id, reason, date: Date.now() });

		fs.writeFileSync(dbPath, JSON.stringify(db, null, 2));
		message.channel.send(`⚠️ Warned ${user.tag} — ${reason}`);
	}
};

