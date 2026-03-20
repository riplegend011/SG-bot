const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('queue')
    .setDescription('Show the current music queue'),
  name: 'queue',
  description: 'Show the current music queue',
  aliases: [],
  async execute(context, args, client, config) {
    try {
      const guild = context?.guild;
      if (!guild) {
        return context.reply('This command must be used in a server.');
      }

      const guildId = guild.id;
      const queue = queues.get(guildId) || [];
      const currentSong = currentSongs.get(guildId);

      if (!currentSong && queue.length === 0) {
        return context.reply('No music is currently playing and the queue is empty.');
      }

      const embed = new EmbedBuilder()
        .setTitle('🎵 Music Queue')
        .setColor(0x00AE86);

      if (currentSong) {
        embed.addFields({
          name: 'Now Playing',
          value: `**${currentSong.title}** (${formatDuration(currentSong.duration)})`,
          inline: false
        });
      }

      if (queue.length > 0) {
        const queueList = queue.slice(0, 10).map((song, index) => `${index + 1}. **${song.title}** (${formatDuration(song.duration)})`).join('\n');
        embed.addFields({
          name: `Queue (${queue.length} songs)`,
          value: queueList,
          inline: false
        });
      }

      context.reply({ embeds: [embed] });
    } catch (e) {
      console.error('queue command error', e);
      context.reply('An error occurred while showing the queue.');
    }
  }
};

function formatDuration(seconds) {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const secs = seconds % 60;

  if (hours > 0) {
    return `${hours}:${minutes.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  } else {
    return `${minutes}:${secs.toString().padStart(2, '0')}`;
  }
}