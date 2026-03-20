const fs = require('fs');
const path = require('path');
const { EmbedBuilder } = require('discord.js');

// Security statistics tracking
const securityStats = {
  joinEvents: new Map(), // Track joins per user
  messageStats: new Map(), // Track messages per user
  commandStats: new Map(), // Track command usage
  suspiciousActivity: [], // Log suspicious activities
  bannedUsers: new Set(),
  raidInProgress: false,
  lockedChannels: new Set(),
};

// Global references
let globalClient = null;
let globalConfig = null;

// Security configuration
const SECURITY_CONFIG = {
  // Anti-Raid Settings
  MAX_JOINS_PER_MINUTE: 5, // Max members joining per minute
  MAX_ROLES_CREATED_PER_MINUTE: 3,
  MAX_CHANNELS_DELETED_PER_MINUTE: 3,
  MAX_ROLE_CHANGES_PER_MINUTE: 10,
  
  // Anti-Spam Settings
  MAX_MESSAGES_PER_MINUTE: 20,
  MAX_MENTIONS_PER_MESSAGE: 10,
  MAX_LINKS_PER_MESSAGE: 5,
  
  // Anti-Bot Settings
  MAX_BOT_INVITES_PER_HOUR: 3,
  
  // Command Rate Limiting
  COMMAND_COOLDOWN_MS: 1000,
  
  // Time windows
  TIME_WINDOW_MINUTE: 60000,
  TIME_WINDOW_HOUR: 3600000,
  
  // Action thresholds
  RAID_THRESHOLD: 5, // Suspicious actions threshold
};

/**
 * Initialize security monitoring
 */
function initializeSecurity(client, config) {
  console.log('[SECURITY] Security monitoring initialized');
  
  // Store global references
  globalClient = client;
  globalConfig = config;
  
  // Cleanup old data every 5 minutes
  setInterval(() => cleanupOldData(), 300000);
  
  return {
    checkRaidActivity,
    checkSpamActivity,
    checkCommandRateLimit,
    logSuspiciousActivity,
    lockdownMode,
    getSuspiciousUsers,
    banUser,
    unbanUser,
    getSecurityStats,
  };
}

/**
 * Check for raid activity (mass joins/role changes)
 */
function checkRaidActivity(guild, member, type = 'join') {
  const now = Date.now();
  const userId = member.id;
  
  // Initialize tracking if needed
  if (!securityStats.joinEvents.has(guild.id)) {
    securityStats.joinEvents.set(guild.id, []);
  }
  
  const events = securityStats.joinEvents.get(guild.id);
  const recentEvents = events.filter(e => now - e.timestamp < SECURITY_CONFIG.TIME_WINDOW_MINUTE);
  
  let threat = false;
  let reason = '';
  
  if (type === 'join') {
    // Check for bot spam
    if (member.user.bot) {
      const botJoins = recentEvents.filter(e => e.isBot && e.type === 'join').length;
      if (botJoins >= SECURITY_CONFIG.MAX_JOINS_PER_MINUTE) {
        threat = true;
        reason = `RAID_ALERT: ${botJoins} bot(s) joined in ${SECURITY_CONFIG.TIME_WINDOW_MINUTE / 1000}s`;
      }
    }
    
    // Check for mass user joins
    if (!member.user.bot) {
      const userJoins = recentEvents.filter(e => !e.isBot && e.type === 'join').length;
      if (userJoins >= SECURITY_CONFIG.MAX_JOINS_PER_MINUTE) {
        threat = true;
        reason = `RAID_ALERT: ${userJoins} user(s) joined in ${SECURITY_CONFIG.TIME_WINDOW_MINUTE / 1000}s`;
      }
    }
  }
  
  // Log event
  recentEvents.push({
    userId,
    timestamp: now,
    type,
    isBot: member.user.bot,
    threat,
  });
  
  securityStats.joinEvents.set(guild.id, recentEvents);
  
  if (threat) {
    logSuspiciousActivity(guild, member, reason, 'RAID');
    securityStats.raidInProgress = true;
  }
  
  return { threat, reason };
}

/**
 * Check for spam activity (excessive messages/mentions)
 */
function checkSpamActivity(message) {
  const userId = message.author.id;
  const guildId = message.guild?.id;
  const now = Date.now();
  
  if (!guildId) return { isSpam: false };
  
  // Initialize user stats if needed
  if (!securityStats.messageStats.has(userId)) {
    securityStats.messageStats.set(userId, []);
  }
  
  const userMessages = securityStats.messageStats.get(userId);
  const recentMessages = userMessages.filter(m => now - m.timestamp < SECURITY_CONFIG.TIME_WINDOW_MINUTE);
  
  let isSpam = false;
  let reasons = [];
  
  // Check message frequency
  if (recentMessages.length >= SECURITY_CONFIG.MAX_MESSAGES_PER_MINUTE) {
    isSpam = true;
    reasons.push(`Too many messages (${recentMessages.length}/${SECURITY_CONFIG.MAX_MESSAGES_PER_MINUTE})`);
  }
  
  // Check mentions
  const mentions = message.mentions.size;
  if (mentions > SECURITY_CONFIG.MAX_MENTIONS_PER_MESSAGE) {
    isSpam = true;
    reasons.push(`Too many mentions (${mentions}/${SECURITY_CONFIG.MAX_MENTIONS_PER_MESSAGE})`);
  }
  
  // Check for links/URLs
  const linkCount = (message.content.match(/https?:\/\/\S+/gi) || []).length;
  if (linkCount > SECURITY_CONFIG.MAX_LINKS_PER_MESSAGE) {
    isSpam = true;
    reasons.push(`Too many links (${linkCount}/${SECURITY_CONFIG.MAX_LINKS_PER_MESSAGE})`);
  }
  
  // Check for suspicious invite links
  if (message.content.match(/discord\.gg\/\w+|discordapp\.com\/invite\/\w+/gi)) {
    isSpam = true;
    reasons.push('Suspicious invite link detected');
  }
  
  // Log message
  recentMessages.push({
    timestamp: now,
    content: message.content,
  });
  
  securityStats.messageStats.set(userId, recentMessages);
  
  if (isSpam) {
    logSuspiciousActivity(message.guild, message.author, reasons.join(' | '), 'SPAM');
  }
  
  return { isSpam, reasons };
}

/**
 * Check command rate limiting
 */
function checkCommandRateLimit(user, commandName) {
  const userId = user.id;
  const now = Date.now();
  
  if (!securityStats.commandStats.has(userId)) {
    securityStats.commandStats.set(userId, []);
  }
  
  const userCommands = securityStats.commandStats.get(userId);
  const recentCommands = userCommands.filter(c => now - c.timestamp < SECURITY_CONFIG.COMMAND_COOLDOWN_MS);
  
  if (recentCommands.length > 0) {
    return {
      limited: true,
      cooldownMs: SECURITY_CONFIG.COMMAND_COOLDOWN_MS - (now - recentCommands[0].timestamp),
    };
  }
  
  recentCommands.push({
    timestamp: now,
    command: commandName,
  });
  
  securityStats.commandStats.set(userId, recentCommands);
  
  return { limited: false };
}

/**
 * Log suspicious activity
 */
function logSuspiciousActivity(guild, user, reason, type = 'SUSPICIOUS') {
  const activity = {
    timestamp: new Date(),
    guild: guild.name,
    guildId: guild.id,
    user: user.username,
    userId: user.id,
    userIsBot: user.bot,
    reason,
    type,
  };
  
  securityStats.suspiciousActivity.push(activity);
  
  // Keep only last 1000 activities
  if (securityStats.suspiciousActivity.length > 1000) {
    securityStats.suspiciousActivity.shift();
  }
  
  console.log(`[SECURITY - ${type}] ${user.username} (${user.id}) in ${guild.name}: ${reason}`);
  
  // Save to file
  saveSuspiciousActivityLog(activity);
  
  // Send to Discord log channel
  sendToLogChannel(guild, user, reason, type);
}

/**
 * Save suspicious activity to file
 */
function saveSuspiciousActivityLog(activity) {
  try {
    const logDir = path.join(__dirname, '../logs');
    if (!fs.existsSync(logDir)) {
      fs.mkdirSync(logDir, { recursive: true });
    }
    
    const logFile = path.join(logDir, 'security.log');
    const logEntry = JSON.stringify(activity) + '\n';
    fs.appendFileSync(logFile, logEntry);
  } catch (e) {
    console.error('[SECURITY] Failed to save log:', e);
  }
}

/**
 * Send security log to Discord channel
 */
async function sendToLogChannel(guild, user, reason, type = 'SUSPICIOUS') {
  try {
    if (!globalClient || !globalConfig) {
      return;
    }
    
    const logChannelId = globalConfig.logChannel;
    if (!logChannelId) {
      return;
    }
    
    const logChannel = await globalClient.channels.fetch(logChannelId).catch(() => null);
    if (!logChannel || !logChannel.isTextBased()) {
      console.error('[SECURITY] Log channel not found or is not a text channel');
      return;
    }
    
    // Determine color based on type
    let color = 0xFF0000; // Red by default
    let icon = '⚠️';
    
    switch (type) {
      case 'RAID':
        color = 0xFF0000; // Red
        icon = '🚨';
        break;
      case 'SPAM':
        color = 0xFF9900; // Orange
        icon = '🚫';
        break;
      case 'BAN':
        color = 0x660000; // Dark Red
        icon = '🔒';
        break;
      case 'LOCKDOWN':
        color = 0xFF0000; // Red
        icon = '🔐';
        break;
      default:
        color = 0xFFFF00; // Yellow
        icon = '⚠️';
    }
    
    const embed = new EmbedBuilder()
      .setTitle(`${icon} ${type} - Security Alert`)
      .setColor(color)
      .addFields(
        { name: '👤 User', value: `${user.username} (${user.id})`, inline: true },
        { name: '🤖 Is Bot', value: user.bot ? 'Yes' : 'No', inline: true },
        { name: '🏰 Server', value: guild.name, inline: true },
        { name: '📝 Reason', value: reason, inline: false }
      )
      .setTimestamp()
      .setFooter({ text: 'Security Monitor' });
    
    await logChannel.send({ embeds: [embed] }).catch(e => {
      console.error('[SECURITY] Failed to send log to channel:', e.message);
    });
  } catch (e) {
    console.error('[SECURITY] Error sending to log channel:', e);
  }
}

/**
 * Send lockdown event to log channel
 */
async function sendLockdownLog(guild, enable) {
  try {
    if (!globalClient || !globalConfig) {
      return;
    }
    
    const logChannelId = globalConfig.logChannel;
    if (!logChannelId) {
      return;
    }
    
    const logChannel = await globalClient.channels.fetch(logChannelId).catch(() => null);
    if (!logChannel || !logChannel.isTextBased()) {
      return;
    }
    
    const embed = new EmbedBuilder()
      .setTitle(`🔐 Server ${enable ? 'LOCKED' : 'UNLOCKED'}`)
      .setColor(enable ? 0xFF0000 : 0x00FF00)
      .addFields(
        { name: '🏰 Server', value: guild.name, inline: true },
        { name: '⏰ Status', value: enable ? 'LOCKED' : 'UNLOCKED', inline: true },
        { name: '📢 Reason', value: 'Emergency Security Lockdown', inline: false }
      )
      .setTimestamp()
      .setFooter({ text: 'Security Monitor' });
    
    await logChannel.send({ embeds: [embed] }).catch(e => {
      console.error('[SECURITY] Failed to send lockdown log:', e.message);
    });
  } catch (e) {
    console.error('[SECURITY] Error sending lockdown log:', e);
  }
}

/**
 * Enable server-wide lockdown mode
 */
async function lockdownMode(guild, enable = true) {
  try {
    const channels = guild.channels.cache;
    let lockedCount = 0;
    
    for (const channel of channels.values()) {
      // Skip system channels
      if (channel.isDMBased()) continue;
      
      try {
        if (enable) {
          // Lock channel
          await channel.permissionOverwrites.edit(guild.roles.everyone, {
            SendMessages: false,
            Connect: false,
            Speak: false,
            Stream: false,
          });
          securityStats.lockedChannels.add(channel.id);
          lockedCount++;
        } else {
          // Unlock channel
          await channel.permissionOverwrites.delete(guild.roles.everyone);
          securityStats.lockedChannels.delete(channel.id);
          lockedCount++;
        }
      } catch (e) {
        console.error(`[SECURITY] Failed to ${enable ? 'lock' : 'unlock'} channel ${channel.name}:`, e.message);
      }
    }
    
    const status = enable ? 'LOCKED' : 'UNLOCKED';
    console.log(`[SECURITY] Server ${status}: ${lockedCount} channels affected`);
    
    // Send lockdown log to Discord
    await sendLockdownLog(guild, enable);
    
    return { success: true, lockedCount, status };
  } catch (e) {
    console.error('[SECURITY] Lockdown mode error:', e);
    return { success: false, error: e.message };
  }
}

/**
 * Get suspicious users
 */
function getSuspiciousUsers(guild, threshold = SECURITY_CONFIG.RAID_THRESHOLD) {
  const now = Date.now();
  const recentActivities = securityStats.suspiciousActivity.filter(
    a => a.guildId === guild.id && (now - new Date(a.timestamp).getTime()) < 3600000
  );
  
  const userCounts = {};
  recentActivities.forEach(activity => {
    userCounts[activity.userId] = (userCounts[activity.userId] || 0) + 1;
  });
  
  return Object.entries(userCounts)
    .filter(([_, count]) => count >= threshold)
    .map(([userId, count]) => ({
      userId,
      suspiciousActivityCount: count,
    }));
}

/**
 * Ban user from using bot commands
 */
async function banUser(userId, reason = 'Security violation', guild = null) {
  securityStats.bannedUsers.add(userId);
  console.log(`[SECURITY] User ${userId} banned: ${reason}`);
  
  // Send ban log to Discord
  if (guild && globalClient) {
    try {
      const user = await globalClient.users.fetch(userId).catch(() => null);
      if (user) {
        const logChannelId = globalConfig?.logChannel;
        if (logChannelId) {
          const logChannel = await globalClient.channels.fetch(logChannelId).catch(() => null);
          if (logChannel && logChannel.isTextBased()) {
            const embed = new EmbedBuilder()
              .setTitle('🔒 User Banned from Bot')
              .setColor(0x660000)
              .addFields(
                { name: '👤 User', value: `${user.username} (${user.id})`, inline: true },
                { name: '🏰 Server', value: guild.name, inline: true },
                { name: '📝 Reason', value: reason, inline: false }
              )
              .setTimestamp()
              .setFooter({ text: 'Security Monitor' });
            
            await logChannel.send({ embeds: [embed] }).catch(() => {});
          }
        }
      }
    } catch (e) {
      console.error('[SECURITY] Error sending ban log:', e);
    }
  }
  
  return true;
}

/**
 * Unban user
 */
async function unbanUser(userId, guild = null) {
  securityStats.bannedUsers.delete(userId);
  console.log(`[SECURITY] User ${userId} unbanned`);
  
  // Send unban log to Discord
  if (guild && globalClient) {
    try {
      const user = await globalClient.users.fetch(userId).catch(() => null);
      if (user) {
        const logChannelId = globalConfig?.logChannel;
        if (logChannelId) {
          const logChannel = await globalClient.channels.fetch(logChannelId).catch(() => null);
          if (logChannel && logChannel.isTextBased()) {
            const embed = new EmbedBuilder()
              .setTitle('✅ User Unbanned from Bot')
              .setColor(0x00FF00)
              .addFields(
                { name: '👤 User', value: `${user.username} (${user.id})`, inline: true },
                { name: '🏰 Server', value: guild.name, inline: true }
              )
              .setTimestamp()
              .setFooter({ text: 'Security Monitor' });
            
            await logChannel.send({ embeds: [embed] }).catch(() => {});
          }
        }
      }
    } catch (e) {
      console.error('[SECURITY] Error sending unban log:', e);
    }
  }
  
  return true;
}

/**
 * Check if user is banned
 */
function isUserBanned(userId) {
  return securityStats.bannedUsers.has(userId);
}

/**
 * Get security statistics
 */
function getSecurityStats() {
  return {
    suspiciousActivitiesCount: securityStats.suspiciousActivity.length,
    recentActivities: securityStats.suspiciousActivity.slice(-20),
    bannedUsersCount: securityStats.bannedUsers.size,
    raidInProgress: securityStats.raidInProgress,
    lockedChannelsCount: securityStats.lockedChannels.size,
  };
}

/**
 * Cleanup old data
 */
function cleanupOldData() {
  const now = Date.now();
  const oneHourAgo = now - SECURITY_CONFIG.TIME_WINDOW_HOUR;
  
  // Cleanup message stats
  for (const [userId, messages] of securityStats.messageStats.entries()) {
    const recent = messages.filter(m => m.timestamp > oneHourAgo);
    if (recent.length === 0) {
      securityStats.messageStats.delete(userId);
    } else {
      securityStats.messageStats.set(userId, recent);
    }
  }
  
  // Cleanup command stats
  for (const [userId, commands] of securityStats.commandStats.entries()) {
    const recent = commands.filter(c => c.timestamp > oneHourAgo);
    if (recent.length === 0) {
      securityStats.commandStats.delete(userId);
    } else {
      securityStats.commandStats.set(userId, recent);
    }
  }
  
  // Cleanup join events
  for (const [guildId, events] of securityStats.joinEvents.entries()) {
    const recent = events.filter(e => e.timestamp > oneHourAgo);
    if (recent.length === 0) {
      securityStats.joinEvents.delete(guildId);
    } else {
      securityStats.joinEvents.set(guildId, recent);
    }
  }
}

module.exports = {
  initializeSecurity,
  checkRaidActivity,
  checkSpamActivity,
  checkCommandRateLimit,
  logSuspiciousActivity,
  lockdownMode,
  getSuspiciousUsers,
  banUser,
  unbanUser,
  isUserBanned,
  getSecurityStats,
  SECURITY_CONFIG,
};
