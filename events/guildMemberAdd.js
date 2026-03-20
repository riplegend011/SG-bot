const { EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, PermissionsBitField, ChannelType } = require('discord.js');
const security = require('../handlers/security');
const fs = require('fs');
const path = require('path');

const INVITES_DB_PATH = path.join(__dirname, '../database/invites.json');

// Ensure invites database exists
if (!fs.existsSync(INVITES_DB_PATH)) {
  fs.writeFileSync(INVITES_DB_PATH, JSON.stringify({}, null, 2));
}

function loadInvites() {
  try {
    return JSON.parse(fs.readFileSync(INVITES_DB_PATH, 'utf8'));
  } catch (e) {
    return {};
  }
}

function saveInvites(data) {
  fs.writeFileSync(INVITES_DB_PATH, JSON.stringify(data, null, 2));
}

module.exports = {
	name: 'guildMemberAdd',
	async execute(member, client, config) {
		try {
			const guild = member.guild;

			// Security: Check for raid activity
			const raidCheck = security.checkRaidActivity(guild, member, 'join');
			if (raidCheck.threat) {
				console.log(`[RAID DETECTED] ${raidCheck.reason}`);
				return;
			}

			// Invite tracking
			try {
				const guildId = guild.id;
				const oldInvites = client.invitesCache.get(guildId) || new Map();
				const currentInvites = await guild.invites.fetch();

				let usedInvite = null;
				for (const invite of currentInvites.values()) {
					const oldUses = oldInvites.get(invite.code) || 0;
					if (invite.uses > oldUses) {
						usedInvite = invite;
						break;
					}
				}

				// Update cache
				const updatedCache = new Map();
				for (const invite of currentInvites.values()) {
					updatedCache.set(invite.code, invite.uses);
				}
				client.invitesCache.set(guildId, updatedCache);

				const invitesDb = loadInvites();
				if (!invitesDb[guildId]) invitesDb[guildId] = {};

				if (usedInvite) {
					const inviterId = usedInvite.inviter?.id;
					if (inviterId) {
						if (!invitesDb[guildId][inviterId]) invitesDb[guildId][inviterId] = { total: 0, valid: 0, fake: 0, left: 0 };
						invitesDb[guildId][inviterId].total += 1;
						invitesDb[guildId][inviterId].valid += 1;
					}

					const logChannelId = config.inviteTrackerChannel;
					if (logChannelId) {
						const logChannel = guild.channels.cache.get(logChannelId);
						if (logChannel) {
							const embed = new EmbedBuilder()
								.setTitle('👋 Member Joined')
								.setDescription(`${member.user} joined the server (invited by ${usedInvite.inviter?.tag || 'unknown'})`)
								.setColor(0x00FF00)
								.setTimestamp();
							logChannel.send({ embeds: [embed] }).catch(() => {});
						}
					}
				} else {
					const logChannelId = config.inviteTrackerChannel;
					if (logChannelId) {
						const logChannel = guild.channels.cache.get(logChannelId);
						if (logChannel) {
							const embed = new EmbedBuilder()
								.setTitle('👋 Member Joined')
								.setDescription(`${member.user} joined the server (inviter not found)`)
								.setColor(0x00FF00)
								.setTimestamp();
							logChannel.send({ embeds: [embed] }).catch(() => {});
						}
					}
				}

				saveInvites(invitesDb);
			} catch (e) {
				console.error('Invite tracking error:', e);
			}

			// 1) Give the auto/unverified role if configured
			const autoRoleId = config.autoRole;
			if (autoRoleId) {
				try {
					const botMember = guild.members.me || await guild.members.fetch(client.user.id).catch(() => null);
					if (botMember && botMember.permissions.has(PermissionsBitField.Flags.ManageRoles)) {
						const role = guild.roles.cache.get(autoRoleId) || await guild.roles.fetch(autoRoleId).catch(() => null);
						if (role) {
							// Ensure bot's highest role is above the role to assign
							if (botMember.roles.highest.position > role.position) {
								await member.roles.add(role.id).catch(() => {});
							} else {
								console.warn('Cannot assign autoRole: bot role not high enough');
							}
						} else {
							console.warn('autoRole configured but role not found');
						}
					} else {
						console.warn('Bot missing ManageRoles permission; cannot assign autoRole');
					}
				} catch (err) {
					console.error('Error assigning autoRole:', err);
				}
			}

			// 2) DM the user a private welcome embed with verify button (only visible to them)
			const embed = new EmbedBuilder()
				.setTitle(`Welcome, ${member.user.username}!`)
				.setDescription(`Welcome to ${guild.name}, ${member.user}!\n\nClick the button below to verify and get access.`)
				.setColor(0x00AE86)
				.setImage('https://i.imgur.com/vdGxGk0.jpeg')
				.setTimestamp();

			const button = new ButtonBuilder()
				.setCustomId('verify-button')
				.setLabel('Verify')
				.setStyle(ButtonStyle.Primary);

			const row = new ActionRowBuilder().addComponents(button);

			try {
				// Create a private thread in the verify channel so only the user and bot can see it
				const channelId = config.verifyChannel || config.welcomeChannel;
				const ch = guild.channels.cache.get(channelId) || await guild.channels.fetch(channelId).catch(() => null);
				if (ch && ch.isTextBased && ch.threads) {
					const threadName = `verify-${member.user.username}-${member.id}`.slice(0, 100);
					const thread = await ch.threads.create({
						name: threadName,
						autoArchiveDuration: 60,
						type: ChannelType.PrivateThread
					}).catch(() => null);

					if (thread) {
						// add the member to the private thread
						await thread.members.add(member.id).catch(() => null);
						await thread.send({ embeds: [embed], components: [row] }).catch(() => null);
						return;
					}
				}

				// Fallback to DM if thread creation failed
				await member.send({ embeds: [embed], components: [row] });
			} catch (err) {
				// If DM fails, fallback to channel message (visible to all)
				const channelId = config.verifyChannel || config.welcomeChannel;
				if (!channelId) return;
				const ch = guild.channels.cache.get(channelId) || await guild.channels.fetch(channelId).catch(() => null);
				if (!ch || !ch.send) return;
				await ch.send({ content: `Welcome ${member}`, embeds: [embed], components: [row] }).catch(err => console.error('Failed to send welcome message fallback:', err));
			}
		} catch (e) {
			console.error(e);
		}
	}
};


