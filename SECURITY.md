# 🛡️ SG-Bot Security System

A comprehensive security system designed to protect your Discord server from raids, hacks, spam, and abuse.

## Features

### 1. **Anti-Raid Protection**
- Detects mass user/bot joins in short timeframe
- Tracks unusual joining patterns
- Configurable thresholds for alerts
- **Default**: Max 5 joins per minute triggers alert

### 2. **Anti-Spam System**
- Limits messages per user (default: 20/min)
- Detects excessive mentions (default: 10 per message)
- Monitors link spam (default: 5 links per message)
- Detects Discord invite links automatically
- Removes offending messages silently

### 3. **Command Rate Limiting**
- Prevents command spam/botting
- Per-user cooldown enforcement
- Protects against automation attacks
- **Default**: 1 command per second per user

### 4. **User Banning System**
- Ban users from using bot commands
- Track banned users across sessions
- Permanent ban list per bot instance

### 5. **Server Lockdown Mode**
- Emergency server-wide lock
- Closes all channels instantly
- Prevents messages, voice connections, streaming
- One-command unlock when threat passes

### 6. **Suspicious Activity Logging**
- Logs all security events
- Tracks by user, guild, and type
- Persistent file-based logging
- **NEW**: Real-time Discord channel logging
- Helps investigate past incidents

### 7. **Discord Channel Logs**
- 📡 All security events sent to log channel in real-time
- 🎨 Color-coded embeds for different event types
- 📝 Persistent record visible to admins
- 🔔 Immediate notifications of security threats
- Prevents command spam/botting
- Per-user cooldown enforcement
- Protects against automation attacks
- **Default**: 1 command per second per user

### 4. **User Banning System**
- Ban users from using bot commands
- Track banned users across sessions
- Permanent ban list per bot instance

### 5. **Server Lockdown Mode**
- Emergency server-wide lock
- Closes all channels instantly
- Prevents messages, voice connections, streaming
- One-command unlock when threat passes

### 6. **Suspicious Activity Logging**
- Logs all security events
- Tracks by user, guild, and type
- Persistent file-based logging
- Helps investigate past incidents

### 7. **Permission-Based Admin Controls**
- Only Server Owner/Admins can use security commands
- Same restrictions on `joinvc`/`leavevc` commands
- Role hierarchy enforcement

## Commands

### `/security lockdown <lock|unlock>`
Lock or unlock the entire server. Only admins/owner.
```
/security lockdown lock     → Locks all channels
/security lockdown unlock   → Unlocks all channels
```

### `/security suspicious`
View currently suspicious users (last hour).
```
Shows: User ID, Username, Activity Count
```

### `/security ban-user <user> [reason]`
Ban a user from using bot commands.
```
/security ban-user @user "Raid account"
```

### `/security unban-user <user>`
Unban a user from bot commands.
```
/security unban-user @user
```

### `/security stats`
View security statistics and recent activities.
```
Shows: Activity count, banned users, raid status, locked channels
```

## Configuration

### Setup Log Channel
To enable Discord logging, add/update the `logChannel` in `config/config.json`:

```json
{
  "prefix": "!",
  "guildId": "YOUR_GUILD_ID",
  "logChannel": "YOUR_LOG_CHANNEL_ID",
  "autoRole": "YOUR_AUTO_ROLE_ID",
  "verifiedRole": "YOUR_VERIFIED_ROLE_ID",
  "verifyChannel": "YOUR_VERIFY_CHANNEL_ID",
  "token": "YOUR_BOT_TOKEN"
}
```

**Steps to setup:**
1. Create a private channel called `#security-logs` (or similar)
2. Right-click the channel → Copy Channel ID
3. Paste the ID as the `logChannel` value in `config.json`
4. Ensure the bot has **Send Messages** and **Embed Links** permissions

### Security Settings
All security thresholds can be customized in `handlers/security.js`:

```javascript
SECURITY_CONFIG = {
  MAX_JOINS_PER_MINUTE: 5,              // Raid detection
  MAX_MESSAGES_PER_MINUTE: 20,          // Spam detection
  MAX_MENTIONS_PER_MESSAGE: 10,         // Mention spam
  MAX_LINKS_PER_MESSAGE: 5,             // Link spam
  COMMAND_COOLDOWN_MS: 1000,            // Rate limiting
};
```

## How It Works

### Join Detection
When members join, the system:
1. Tracks join timestamps
2. Checks against MAX_JOINS_PER_MINUTE
3. Logs suspicious patterns
4. Alerts on threshold breach

### Spam Detection
For each message:
1. Checks message frequency per user
2. Counts mentions and links
3. Detects invite links
4. Deletes offending messages
5. Warns user

### Command Rate Limiting
Prevents rapid command execution:
1. Tracks last command time per user
2. Enforces COMMAND_COOLDOWN_MS
3. Returns cooldown message if limited

## Logs

Security events are logged to multiple places:

### Discord Channel Logs (`logChannel`)
Real-time embeds sent to your configured log channel:
- 🚨 **RAID**: Bot/user joins threshold exceeded
- 🚫 **SPAM**: Message spam, mentions, or links detected
- 🔒 **BAN**: User banned from bot commands
- 🔐 **LOCKDOWN**: Server locked/unlocked
- ⚠️ **SUSPICIOUS**: Other security alerts

Each log includes:
- User info (name, ID, is bot)
- Server name
- Event reason/description
- Timestamp

### Console Logs
Real-time alerts during bot runtime with log level prefixes

### File Logs
Location: `/logs/security.log` - Persistent records

Format:
```json
{
  "timestamp": "2024-03-19T...",
  "guild": "Server Name",
  "user": "Username",
  "userId": "123456789",
  "reason": "Suspicious activity",
  "type": "SPAM|RAID|SUSPICIOUS|BAN|LOCKDOWN"
}
```

## Example Scenarios

### Scenario 1: Raid Attempt
- 6 accounts join within 30 seconds
- System detects threshold breach
- Logs: "RAID_ALERT: 6 bot(s) joined in 60s"
- Admin can activate lockdown

### Scenario 2: Spam Attack
- User sends 25 messages in 1 minute
- System detects and deletes messages
- Logs: "Too many messages (25/20)"
- User is notified

### Scenario 3: Emergency Lockdown
- Admin detects suspicious activity
- Runs: `/security lockdown lock`
- All channels immediately locked
- Users cannot send messages/join voice
- Admins can still communicate

## Integration Points

The security system integrates with:
- `events/messageCreate.js` - Spam detection
- `events/guildMemberAdd.js` - Raid detection
- `events/interactionCreate.js` - Command rate limiting
- `commands/joinvc.js` - Admin-only enforcement
- `commands/leavevc.js` - Admin-only enforcement

## Best Practices

1. **Regular Monitoring**: Check `/security stats` regularly
2. **Whitelist Trusted Bots**: Adjust `MAX_JOINS_PER_MINUTE` if adding multiple bots
3. **Quick Response**: Use lockdown during active raids
4. **Review Logs**: Check `/logs/security.log` for patterns
5. **Adjust Thresholds**: Tune settings based on your server activity level

## Troubleshooting

### False Positives
- Increase `MAX_*` thresholds in `SECURITY_CONFIG`
- Whitelist trusted users

### Raids Getting Through
- Lower `MAX_JOINS_PER_MINUTE` value
- Ensure bot has necessary permissions
- Check Discord permissions settings

### Logs Not Being Created
- Ensure `/logs` directory exists
- Check file system permissions
- Verify bot has write access

## Support

For issues or questions:
1. Check the log files: `/logs/security.log`
2. Review console output during operation
3. Verify admin/owner permissions
4. Ensure bot has necessary Discord permissions (Manage Roles, Manage Channels, etc.)
