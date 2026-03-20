const config = require('./config/config.json');
// Load environment variables from .env if available (optional)
try { require('dotenv').config(); } catch (e) {}

// Report presence of YouTube cookies without printing values
const ytCookiesRaw = process.env.YT_COOKIES || process.env.YT_COOKIE || '';
if (ytCookiesRaw && ytCookiesRaw.trim().length > 0) {
  const names = ytCookiesRaw.split(';').map(p => (p||'').trim()).filter(Boolean).map(kv => kv.split('=')[0]).filter(Boolean);
  if (names.length) {
    console.log(`[YT_COOKIES] detected cookie names: ${[...new Set(names)].join(', ')}`);
  } else {
    console.log('[YT_COOKIES] present but no cookie names parsed');
  }
} else {
  console.warn('[YT_COOKIES] not set — some YouTube streams may be restricted. Set YT_COOKIES env var or create a .env file with YT_COOKIES="PAPISID=...; SID=...;"');
}
const fs = require('fs');
const { Client, GatewayIntentBits, Collection } = require('discord.js');
const security = require('./handlers/security');

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.GuildVoiceStates
  ]
});

client.commands = new Collection();
client.aliases = new Collection();

// Initialize security system
const securityManager = security.initializeSecurity(client, config);
client.security = securityManager;

// Load Commands (supports aliases)
const commandFiles = fs.readdirSync('./commands').filter(f => f.endsWith('.js'));
for (const file of commandFiles) {
  const command = require(`./commands/${file}`);
  if (!command || !command.name || !command.execute) {
    console.warn(`Skipping invalid command file: ${file}`);
    continue;
  }
  client.commands.set(command.name, command);
  if (command.aliases && Array.isArray(command.aliases)) {
    for (const a of command.aliases) client.aliases.set(a, command.name);
  }
}

// Load Events
const eventFiles = fs.readdirSync('./events').filter(f => f.endsWith('.js'));
for (const file of eventFiles) {
  const event = require(`./events/${file}`);
  if (!event || !event.name || !event.execute) {
    console.warn(`Skipping invalid event file: ${file}`);
    continue;
  }
  client.on(event.name, (...args) => event.execute(...args, client, config));
}

client.invitesCache = new Map();
client.once('clientReady', async () => {
  console.log(`Ready! Logged in as ${client.user.tag}`);

  // Preload invites cache for each guild
  for (const guild of client.guilds.cache.values()) {
    try {
      const guildInvites = await guild.invites.fetch();
      client.invitesCache.set(guild.id, new Map(guildInvites.map(i => [i.code, i.uses])));
    } catch (err) {
      console.warn(`Could not fetch invites for guild ${guild.id}:`, err.message);
    }
  }

  // Register slash commands (guild or global)
  try {
    const slashCommands = [...client.commands.values()]
      .filter(cmd => cmd.data)
      .map(cmd => cmd.data.toJSON());

    if (slashCommands.length) {
      if (config.guildId) {
        const guild = client.guilds.cache.get(config.guildId) || await client.guilds.fetch(config.guildId).catch(() => null);
        if (guild) {
          await guild.commands.set(slashCommands);
          console.log(`Registered ${slashCommands.length} slash command(s) for guild ${config.guildId}`);
        } else {
          console.warn(`Could not fetch guild ${config.guildId}, falling back to global command registration`);
          await client.application.commands.set(slashCommands);
          console.log(`Registered ${slashCommands.length} global slash command(s)`);
        }
      } else {
        await client.application.commands.set(slashCommands);
        console.log(`Registered ${slashCommands.length} global slash command(s)`);
      }
    }
  } catch (err) {
    console.error('Failed to register slash commands:', err);
  }
});

if (!config.token) {
  console.error('Missing bot token in config/config.json (token field required).');
  process.exit(1);
}




client.login(config.token);