const { PermissionsBitField } = require('discord.js');
const security = require('../handlers/security');
const playCommand = require('../commands/play');

module.exports = {
	name: 'interactionCreate',
	async execute(interaction, client, config) {
		try {
			if (!interaction) return;
			if (interaction.isChatInputCommand && interaction.isChatInputCommand()) {
				// Check if user is banned
				if (security.isUserBanned(interaction.user.id)) {
					return interaction.reply({ content: '❌ You are banned from using bot commands.', flags: 64 }).catch(() => {});
				}

				// Rate limit check
				const rateLimitCheck = security.checkCommandRateLimit(interaction.user, interaction.commandName);
				if (rateLimitCheck.limited) {
					return interaction.reply({
						content: `⏱️ Command on cooldown. Wait ${Math.ceil(rateLimitCheck.cooldownMs / 1000)}s`,
						flags: 64,
					}).catch(() => {});
				}

				const cmd = client.commands.get(interaction.commandName);
				if (cmd && cmd.execute) return cmd.execute(interaction, [], client, config);
			}

			// Music control buttons and verify button
			if (interaction.isButton && interaction.isButton()) {
				try {
					if (['music_pause', 'music_resume', 'music_stop', 'music_skip'].includes(interaction.customId)) {
						await playCommand.handleMusicControl(interaction, client);
						return;
					}

					if (interaction.customId === 'verify-button') {
						const member = interaction.member;
						if (!member) return interaction.reply({ content: 'Member not found.', flags: 64 });
						const roleId = config.verifiedRole;
						if (!roleId) return interaction.reply({ content: 'Verified role not configured.', flags: 64 });
						const guild = interaction.guild;
						if (!guild) return interaction.reply({ content: 'Guild not found.', flags: 64 });
						const role = guild.roles.cache.get(roleId) || await guild.roles.fetch(roleId).catch(() => null);
						if (!role) return interaction.reply({ content: 'Verified role does not exist. Check `config.json`.', flags: 64 });
						if (member.roles.cache.has(roleId)) return interaction.reply({ content: 'You are already verified.', flags: 64 });

						// Check bot permissions and role hierarchy
						const botMember = guild.members.me || await guild.members.fetch(client.user.id).catch(() => null);
						if (!botMember) return interaction.reply({ content: 'Bot member object not available.', flags: 64 });
						if (!botMember.permissions.has(PermissionsBitField.Flags.ManageRoles)) {
							return interaction.reply({ content: 'Bot is missing the Manage Roles permission. Grant it and retry.', flags: 64 });
						}
						if (botMember.roles.highest.position <= role.position) {
							return interaction.reply({ content: 'Bot role must be higher than the verified role in Server Settings > Roles.', flags: 64 });
						}

						await member.roles.add(roleId);
						// Remove unverified role if configured
						if (config.autoRole) {
							try {
								if (member.roles.cache.has(config.autoRole)) {
									await member.roles.remove(config.autoRole);
								}
							} catch (err) {
								console.error('Error removing autoRole:', err);
							}
						}
						// Archive the thread
						try {
							if (interaction.channel && interaction.channel.isThread()) {
								await interaction.channel.setArchived(true);
							}
						} catch (err) {
							console.error('Error archiving thread:', err);
						}
						// Delete the original verification message so others can't interact with it anymore
						try {
							if (interaction.message && interaction.message.deletable) await interaction.message.delete();
						} catch (e) {
							console.warn('Failed to delete verification message:', e);
						}
						return interaction.reply({ content: 'You are now verified ✅', flags: 64 });
					}
					} catch (err) {
					console.error('Button interaction error:', err);
					try { interaction.reply({ content: 'An error occurred.', flags: 64 }); } catch (e) {}
				}
			}
		} catch (e) {
			console.error(e);
		}
	}



};

