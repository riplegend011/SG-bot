const { SlashCommandBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, StringSelectMenuBuilder, EmbedBuilder } = require('discord.js');
const { joinVoiceChannel, createAudioPlayer, createAudioResource, AudioPlayerStatus, VoiceConnectionStatus, getVoiceConnection } = require('@discordjs/voice');
const ytdl = require('ytdl-core');
const ytSearch = require('yt-search');
const fs = require('fs');
const path = require('path');

// Store active players and voice connections per guild
const activePlayersMap = new Map();
const activeConnectionsMap = new Map();
const queues = new Map(); // Queue for each guild
const currentSongs = new Map(); // Current song for each guild

module.exports = {
  data: new SlashCommandBuilder()
    .setName('play')
    .setDescription('Play music from YouTube by name or URL')
    .addStringOption(option =>
      option.setName('query')
        .setDescription('Song name or YouTube URL')
        .setRequired(true)),
  name: 'play',
  description: 'Play music from YouTube by name or URL',
  aliases: [],
  async execute(context, args, client, config) {
    try {
      const isSlashCommand = context?.isChatInputCommand?.();
      if (isSlashCommand && !context.deferred && !context.replied) {
        await context.deferReply({ flags: 0 }).catch(() => {});
      }

      const member = context?.member || context?.user;
      const guild = context?.guild;

      const reply = async (message, opts = {}) => {
        if (isSlashCommand) {
          return context.editReply(Object.assign({ content: message }, opts)).catch(() => {});
        }
        if (context?.reply) return context.reply(message).catch(() => {});
        return;
      };

      if (!guild) {
        return reply('This command must be used in a server.', { flags: 64 });
      }

      // Check if user is in a voice channel
      const voiceChannel = member?.voice?.channel;
      if (!voiceChannel) {
        return reply('You must be in a voice channel to use this command.', { flags: 64 });
      }

      // Get the query
      let query;
      if (isSlashCommand) {
        query = context.options.getString('query');
      } else {
        query = args.join(' ');
      }

      if (!query) {
        return reply('Please provide a song name or YouTube URL.', { flags: 64 });
      }

      // Search for the song
      const video = await findVideo(query);
      if (!video) {
          return reply('No video found for that query.', { flags: 64 });
        }

      // Add to queue
      const guildId = guild.id;
      if (!queues.has(guildId)) {
        queues.set(guildId, []);
      }
      queues.get(guildId).push(video);

      // If not currently playing, start playing
      if (!activePlayersMap.has(guildId)) {
        try {
          await playSong(guildId, voiceChannel, context, isSlashCommand);
          } catch (playErr) {
          console.warn('playSong execution issue:', playErr);
          return reply('Could not play that track. It may be unavailable.', { flags: 64 });
        }
      } else {
        const embed = new EmbedBuilder()
          .setTitle('🎵 Added to Queue')
          .setDescription(`**${video.title}** has been added to the queue.`)
          .setColor(0x00AE86);
        if (isSlashCommand) {
          await context.editReply({ embeds: [embed] }).catch(() => {});
        } else {
          await context.reply({ embeds: [embed] }).catch(() => {});
        }
      }
    } catch (e) {
      if (e && (e.statusCode === 410 || e.statusCode === 403)) {
        return reply('This video is unavailable or blocked. Please try another link.', { flags: 64 });
      }
      console.error('play command error', e);
      try {
        await reply('An error occurred while playing music.', { flags: 64 });
      } catch {}
    }
  }
};

async function findVideo(query) {
  try {
    if (ytdl.validateURL(query)) {
      const info = await ytdl.getInfo(query, process.env.YT_COOKIES ? { requestOptions: { headers: { cookie: process.env.YT_COOKIES } } } : undefined);
      return {
        title: info.videoDetails.title,
        url: query,
        duration: parseInt(info.videoDetails.lengthSeconds, 10)
      };
    }

    const searchResult = await ytSearch(query);
    if (!searchResult || !searchResult.videos || searchResult.videos.length === 0) {
      return null;
    }

    const video = searchResult.videos[0];
    return {
      title: video.title,
      url: video.url,
      duration: video.seconds
    };
  } catch (error) {
    console.warn('findVideo warning:', error.message || error);
    if (error && (error.statusCode === 410 || error.statusCode === 403)) {
      return null;
    }
    throw error;
  }
}

// Attempt to create a ytdl stream with a few retries to work around transient 410/connection issues
async function getStreamWithRetries(url, maxAttempts = 3) {
  const options = {
    filter: 'audioonly',
    highWaterMark: 1 << 25,
    quality: 'highestaudio',
    requestOptions: { headers: Object.assign({ 'User-Agent': 'DiscordBot' }, process.env.YT_COOKIES ? { cookie: process.env.YT_COOKIES } : {}) }
  };

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      // Perform a quick info check first to detect unavailable videos early
      await ytdl.getInfo(url, process.env.YT_COOKIES ? { requestOptions: { headers: { cookie: process.env.YT_COOKIES } } } : undefined);

      const stream = ytdl(url, options);

      // Wait for either data (stream working) or an immediate error
      await new Promise((resolve, reject) => {
        const onData = () => {
          cleanup();
          resolve();
        };
        const onError = (err) => {
          cleanup();
          reject(err);
        };
        const timer = setTimeout(() => {
          cleanup();
          // assume stream is fine after short timeout
          resolve();
        }, 1200);

        function cleanup() {
          stream.off('data', onData);
          stream.off('error', onError);
          clearTimeout(timer);
        }

        stream.once('data', onData);
        stream.once('error', onError);
      });

      return stream;
    } catch (err) {
      console.warn(`getStreamWithRetries attempt ${attempt} failed for ${url}:`, err && err.message ? err.message : err);
      if (attempt === maxAttempts) throw err;
      // small backoff before retry
      await new Promise(r => setTimeout(r, 700));
    }
  }
}

async function playSong(guildId, voiceChannel, context, isSlashCommand=false) {
  const queue = queues.get(guildId);
  if (!queue || queue.length === 0) {
    activePlayersMap.delete(guildId);
    currentSongs.delete(guildId);
    const existingConnection = getVoiceConnection(guildId);
    if (existingConnection) {
      existingConnection.destroy();
      activeConnectionsMap.delete(guildId);
    }
    return;
  }

  const song = queue.shift();
  currentSongs.set(guildId, song);

  let connection = getVoiceConnection(guildId) || activeConnectionsMap.get(guildId);
  if (!connection || connection.state.status === VoiceConnectionStatus.Destroyed) {
    connection = joinVoiceChannel({
      channelId: voiceChannel.id,
      guildId: voiceChannel.guild.id,
      adapterCreator: voiceChannel.guild.voiceAdapterCreator
    });
    activeConnectionsMap.set(guildId, connection);

    connection.on(VoiceConnectionStatus.Disconnected, async (oldState, newState) => {
      console.warn(`Voice connection disconnected for guild ${guildId}: ${oldState.status} -> ${newState.status}`);
      try {
        if (oldState.status === VoiceConnectionStatus.Ready && newState.status === VoiceConnectionStatus.Disconnected) {
          setTimeout(() => {
            const conn = getVoiceConnection(guildId);
            if (conn && conn.state.status !== VoiceConnectionStatus.Ready) {
              conn.destroy();
              activeConnectionsMap.delete(guildId);
              activePlayersMap.delete(guildId);
            }
          }, 5000);
        } else {
          connection.destroy();
          activeConnectionsMap.delete(guildId);
          activePlayersMap.delete(guildId);
        }
      } catch (err) {
        console.error('Error handling voice disconnection:', err);
        connection.destroy();
        activeConnectionsMap.delete(guildId);
        activePlayersMap.delete(guildId);
      }
    });

    connection.on('error', (error) => {
      console.error('Voice connection error:', error);
      connection.destroy();
      activeConnectionsMap.delete(guildId);
      activePlayersMap.delete(guildId);
    });
  }

  let player = activePlayersMap.get(guildId);
  if (!player) {
    player = createAudioPlayer();
    activePlayersMap.set(guildId, player);
    connection.subscribe(player);

    player.on(AudioPlayerStatus.Idle, async () => {
      await playSong(guildId, voiceChannel, context, isSlashCommand);
    });

    player.on('error', async (error) => {
      console.error('Audio player error:', error);
      // If the underlying stream failed with a 410/Gone we should skip and notify
      const msgText = (error && error.message) ? error.message : '';
      const isGone = /Status code\s*:\s*410/.test(msgText) || (error && error.statusCode === 410);
      if (isGone) {
        try {
          const msg = `⚠️ Cannot play **${song.title}**; video unavailable or blocked. Skipping.`;
          if (isSlashCommand && context?.followUp) await context.followUp({ content: msg, flags: 64 }).catch(() => {});
          else if (context?.channel) await context.channel.send({ content: msg }).catch(() => {});
        } catch {}
        try { error.resource?.playStream?.destroy?.(); } catch {}
        return playSong(guildId, voiceChannel, context, isSlashCommand);
      }

      if (error && error.resource) {
        try { error.resource.playStream.destroy?.(); } catch {}
      }
      await playSong(guildId, voiceChannel, context, isSlashCommand);
    });
  }

    try {
    const stream = await getStreamWithRetries(song.url, 3);
    const resource = createAudioResource(stream);
    player.play(resource);

    const nowPlayingEmbed = new EmbedBuilder()
      .setTitle('🎵 Now Playing')
      .setDescription(`**${song.title}**\nDuration: ${formatDuration(song.duration)}`)
      .setColor(0x00AE86);

    const sendNowPlaying = async (msg) => {
      if (isSlashCommand && context?.followUp) {
        await context.followUp(msg).catch(() => {});
      } else if (context?.channel) {
        await context.channel.send(msg).catch(() => {});
      }
    };
    await sendNowPlaying({ embeds: [nowPlayingEmbed] });
  } catch (error) {
    console.error('Failed to play song:', error);
    const isUnavailable = error && (error.statusCode === 410 || error.statusCode === 403 || /Status code\s*:\s*410/.test(error.message || ''));

    if (isUnavailable) {
      // Try to find an alternate video with the same title before skipping
      try {
        const search = await ytSearch(song.title);
        const alt = search && search.videos && search.videos.find(v => v.url !== song.url);
        if (alt) {
          queues.get(guildId).unshift({ title: alt.title, url: alt.url, duration: alt.seconds });
          const tryMsg = `⚠️ Original source unavailable — trying alternate source: **${alt.title}**`;
          if (isSlashCommand && context?.followUp) await context.followUp({ content: tryMsg, flags: 64 }).catch(() => {});
          else if (context?.channel) await context.channel.send({ content: tryMsg }).catch(() => {});
          return playSong(guildId, voiceChannel, context, isSlashCommand);
        }
      } catch (searchErr) {
        console.warn('Alternate video search failed:', searchErr && searchErr.message ? searchErr.message : searchErr);
      }

      const msg = `⚠️ Cannot play **${song.title}**; video unavailable or blocked. Skipping.`;
      if (isSlashCommand && context?.followUp) {
        await context.followUp({ content: msg, flags: 64 }).catch(() => {});
      } else if (context?.channel) {
        await context.channel.send({ content: msg }).catch(() => {});
      }
      return playSong(guildId, voiceChannel, context, isSlashCommand);
    }

    if (error && error.message && error.message.includes('Cannot perform IP discovery')) {
      const response = '⚠️ Voice connection failed: your environment may block UDP. Try running the bot on a system with UDP support for Discord voice.';
      if (isSlashCommand && context?.followUp) {
        await context.followUp({ content: response, flags: 64 }).catch(() => {});
      } else if (context?.channel) {
        await context.channel.send({ content: response }).catch(() => {});
      }
      const existingConnection = getVoiceConnection(guildId);
      if (existingConnection) {
        existingConnection.destroy();
      }
      activeConnectionsMap.delete(guildId);
      activePlayersMap.delete(guildId);
      return;
    }

    return playSong(guildId, voiceChannel, context, isSlashCommand);
  }
}

function formatDuration(seconds) {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;

  if (h > 0) {
    return `${h}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  }

  return `${m}:${s.toString().padStart(2, '0')}`;
}

// Handle music controls
async function handleMusicControl(interaction, client) {
  if (!interaction.isButton()) return;

  const buttonId = interaction.customId;
  if (!['music_pause', 'music_resume', 'music_stop', 'music_skip'].includes(buttonId)) return;

  try {
    const guildId = interaction.guildId;
    const player = activePlayersMap.get(guildId);

    if (!player) {
      return interaction.reply({ content: 'No music is currently playing.', flags: 64 });
    }

    if (buttonId === 'music_pause') {
      player.pause();
      await interaction.reply({ content: '⏸️ Music paused.', flags: 64 });
    } else if (buttonId === 'music_resume') {
      player.unpause();
      await interaction.reply({ content: '▶️ Music resumed.', flags: 64 });
    } else if (buttonId === 'music_stop') {
      player.stop();
      await interaction.reply({ content: '⏹️ Music stopped.', flags: 64 });
    } else if (buttonId === 'music_skip') {
      player.stop();
      await interaction.reply({ content: '⏭️ Skipped to next song.', flags: 64 });
    }
  } catch (e) {
    console.error('Music control error', e);
    try {
      await interaction.reply({ content: 'An error occurred.', flags: 64 });
    } catch {}
  }
}

module.exports.handleMusicControl = handleMusicControl;

// Queue management helpers
function getQueue(guildId) {
  return queues.get(guildId) || [];
}

function skipSong(guildId) {
  const player = activePlayersMap.get(guildId);
  if (player) player.stop();
}

function shuffleQueue(guildId) {
  const q = queues.get(guildId);
  if (!q || q.length <= 1) return;
  for (let i = q.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [q[i], q[j]] = [q[j], q[i]];
  }
}

function removeFromQueue(guildId, index) {
  const q = queues.get(guildId);
  if (!q) return null;
  if (index < 0 || index >= q.length) return null;
  return q.splice(index, 1)[0];
}

function clearQueue(guildId) {
  queues.set(guildId, []);
}

module.exports.getQueue = getQueue;
module.exports.skipSong = skipSong;
module.exports.shuffleQueue = shuffleQueue;
module.exports.removeFromQueue = removeFromQueue;
module.exports.clearQueue = clearQueue;
