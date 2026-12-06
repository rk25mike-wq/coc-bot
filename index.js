const express = require('express');
const app = express();
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Listening on port ${PORT}`));
require('dotenv').config();
const { REST, Routes, SlashCommandBuilder } = require('discord.js');

// Define your slash commands
const commands = [
  new SlashCommandBuilder()
    .setName('base')
    .setDescription('Get a random base')
    .addStringOption(option =>
      option.setName('category')
        .setDescription('Which category?')
        .setRequired(true)
        .addChoices(
          { name: 'CWL', value: 'cwl' },
          { name: 'Legend 1', value: 'legend1' },
          { name: 'Legend 2', value: 'legend2' },
          { name: 'Legend 3', value: 'legend3' },
          { name: 'Esports', value: 'esports' },
          { name: 'Showcase', value: 'showcase' }
        )),
];

// Register commands with Discord
const rest = new REST({ version: '10' }).setToken(process.env.DISCORD_TOKEN);

(async () => {
  try {
    console.log('Refreshing slash commands...');
    await rest.put(
      Routes.applicationCommands(process.env.CLIENT_ID),
      { body: commands }
    );
    console.log('✅ Slash commands registered!');
  } catch (error) {
    console.error(error);
  }
})();

const fs = require('fs');
const path = require('path');

const CATEGORIES = ['legend1', 'legend2', 'legend3', 'cwl', 'esports', 'showcase'];

function loadBases(category) {
  try {
    const filePath = path.join(__dirname, `${category}.txt`);
    const lines = fs.readFileSync(filePath, 'utf8').split('\n');
    return lines.filter(line => line.trim() !== '');
  } catch (err) {
    return [];
  }
}
const {
  Client, GatewayIntentBits, ModalBuilder, TextInputBuilder, TextInputStyle,
  ActionRowBuilder, EmbedBuilder, ButtonBuilder, ButtonStyle, PermissionFlagsBits
} = require('discord.js');
require('dotenv').config();

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent
  ]
});

const events = new Map();

client.on('ready', () => {
  console.log(`✅ BOT ONLINE: ${client.user.tag}`);
});

setInterval(() => {
  const now = new Date();
  events.forEach(async (event, key) => {
    if (!event.buttonShown && now >= event.regOpen && now < event.regClose) {
      event.buttonShown = true;
      await updateEventMessage(event, true);
    }
    if (!event.buttonRemoved && now >= event.regClose) {
      event.buttonRemoved = true;
      await updateEventMessage(event, false);
      await closeRegistration(event);
      events.delete(key);
    }
  });
}, 60000);

async function updateEventMessage(event, showButton) {
  try {
    const channel = await client.channels.fetch(event.channelId);
    const msg = await channel.messages.fetch(event.messageId);
    const components = showButton ? [
      new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId(`register_${event.id}`)
          .setLabel('📋 Register Here')
          .setStyle(ButtonStyle.Success)
      )
    ] : [];
    await msg.edit({ components });
  } catch (e) { console.error('Update error:', e); }
}

async function closeRegistration(event) {
  try {
    const channel = await client.channels.fetch(event.channelId);
    
    const teamsListEmbed = new EmbedBuilder()
      .setTitle(`✅ Registration Closed — ${event.name}`)
      .setDescription(`**Format:** ${event.format}\n**Total Teams:** ${event.teams.length}`)
      .setColor(0x9932cc);
    
    if (event.eventLogo) {
      try { new URL(event.eventLogo); teamsListEmbed.setImage(event.eventLogo); }
      catch { console.log('⚠️ Invalid logo URL'); }
    }
    
    if (event.teams.length === 0) {
      teamsListEmbed.addFields({ name: 'No teams registered', value: 'Better luck next time!' });
    } else {
      let teamsText = '';
      event.teams.forEach((team, i) => {
        teamsText += `**${i + 1}. ${team.name}** (${team.players.length}/${event.size})\n`;
        team.players.forEach(p => {
          teamsText += `• ${p.discord} — \`${p.tag}\`\n`;
        });
        teamsText += '\n';
      });
      teamsListEmbed.addFields({ name: '📋 Registered Teams', value: teamsText });
    }
    
    await channel.send({ embeds: [teamsListEmbed] });
    
    if (event.teams.length >= 2) {
      await generateMatchCards(event, channel);
    }
  } catch (e) { console.error('Close reg error:', e); }
}

async function generateMatchCards(event, channel) {
  channel.send({ content: '---\n🏆 **MATCHUPS** — First Round\n---' });
  
  for (let i = 0; i < event.teams.length - 1; i += 2) {
    const teamA = event.teams[i];
    const teamB = event.teams[i + 1];
    
    let desc = '';
    if (teamA.logo && teamB.logo) {
      desc = `[${teamA.name}](${teamA.logo})  **⚔️ VS ⚔️**  [${teamB.name}](${teamB.logo})`;
    }
    
    let aPlayers = teamA.players.map(p => `${p.discord}`).join('\n');
    let bPlayers = teamB.players.map(p => `${p.discord}`).join('\n');
    
    const matchEmbed = new EmbedBuilder()
      .setTitle(`${teamA.name}  VS  ${teamB.name}`)
      .setColor(0xff6600)
      .addFields(
        { name: teamA.name, value: aPlayers, inline: true },
        { name: '📅 Due', value: '48 hours', inline: true },
        { name: teamB.name, value: bPlayers, inline: true }
      );
    
    if (desc) matchEmbed.setDescription(desc);
    await channel.send({ embeds: [matchEmbed] });
  }
}

client.on('messageCreate', async message => {
  if (message.author.bot) return;

  function getEvent() {
    return Array.from(events.values()).find(e => e.channelId === message.channelId);
  }

  if (message.content.startsWith('!event-logo')) {
    if (!message.member.permissions.has(PermissionFlagsBits.Administrator)) {
      return message.reply('❌ Only admins can do this.');
    }
    const args = message.content.split(' ');
    const logoUrl = args[1];
    if (!logoUrl) return message.reply('Usage: `!event-logo <image-url>`');
    const event = getEvent();
    if (!event) return message.reply('⚠️ No active event here.');
    event.eventLogo = logoUrl;
    return message.reply('✅ Event logo updated!');
  }

  if (message.content.startsWith('!add-round ')) {
    if (!message.member.permissions.has(PermissionFlagsBits.Administrator)) {
      return message.reply('❌ Only admins can do this.');
    }
    const event = getEvent();
    if (!event) return message.reply('❌ No active event.');
    const roundNames = message.content.slice(11).trim().split(/\s+/);
    event.rounds = roundNames.map(name => ({ name, start: null, end: null }));
    return message.reply(`✅ Rounds set: **${roundNames.join(' → ')}**\nNow set dates with \`!set-dates\``);
  }

  if (message.content.startsWith('!set-dates ')) {
    if (!message.member.permissions.has(PermissionFlagsBits.Administrator)) {
      return message.reply('❌ Only admins can do this.');
    }
    const event = getEvent();
    if (!event) return message.reply('❌ No active event.');
    if (!event.rounds || event.rounds.length === 0) {
      return message.reply('❌ Set round names first: `!add-round Quarter Semi Final`');
    }
    const args = message.content.match(/"([^"]+)"|(\S+)/g);
    if (!args || args.length < 3) {
      return message.reply('Usage: `!set-dates "Round 1" 2026-11-20 2026-11-25`');
    }
    const roundName = args[0].replace(/"/g, '');
    const startStr = args[1];
    const endStr = args[2];
    const round = event.rounds.find(r => r.name.toLowerCase() === roundName.toLowerCase());
    if (!round) {
      return message.reply(`❌ Round not found. Rounds: ${event.rounds.map(r => r.name).join(', ')}`);
    }
    round.start = new Date(startStr + ' UTC');
    round.end = new Date(endStr + ' UTC');
    if (isNaN(round.start.getTime()) || isNaN(round.end.getTime())) {
      return message.reply('❌ Use format: YYYY-MM-DD');
    }
    return message.reply(`✅ **${round.name}:** ${startStr} → ${endStr}`);
  }

  if (message.content === '!bracket') {
    const event = getEvent();
    if (!event) return message.reply('❌ No active event.');
    const embed = new EmbedBuilder()
      .setTitle(`📊 Bracket — ${event.name}`)
      .setDescription(`**Format:** ${event.format}\n**Teams:** ${event.teams.length}`)
      .setColor(0x3498db);
    if (event.rounds && event.rounds.length > 0) {
      let roundsText = '';
      event.rounds.forEach(r => {
        const start = r.start ? r.start.toISOString().slice(0,10) : 'Not set';
        const end = r.end ? r.end.toISOString().slice(0,10) : 'Not set';
        roundsText += `**${r.name}:** ${start} → ${end}\n`;
      });
      embed.addFields({ name: '📅 Schedule', value: roundsText });
    }
    let teamsText = event.teams.length === 0 ? 'No teams yet.' : 
      event.teams.map((t, i) => `${i+1}. **${t.name}** — ${t.players.length}/${event.size}`).join('\n');
    embed.addFields({ name: '📋 Teams', value: teamsText });
    return message.reply({ embeds: [embed] });
  }

  if (message.content === '!teams-list') {
    const event = getEvent();
    if (!event) return message.reply('❌ No active event.');
    if (event.teams.length === 0) return message.reply('📋 No teams registered yet.');
    let text = '📋 **All Registered Teams:**\n\n';
    event.teams.forEach((team, i) => {
      text += `**${i + 1}. ${team.name}**\n`;
      team.players.forEach(p => text += `  • ${p.discord} — \`${p.tag}\`\n`);
      text += '\n';
    });
    return message.reply(text);
  }

  if (message.content.startsWith('!register-team ')) {
    const event = getEvent();
    if (!event) return message.reply('❌ No active registration here.');
    const now = new Date();
    if (now < event.regOpen) return message.reply('⏳ Registration not open yet.');
    if (now >= event.regClose) return message.reply('🔒 Registration closed.');
    const teamName = message.content.slice(15).trim();
    if (!teamName) return message.reply('Usage: `!register-team YourTeamName`');
    if (event.teams.find(t => t.name.toLowerCase() === teamName.toLowerCase())) {
      return message.reply('❌ That team name already exists!');
    }
    event.teams.push({ name: teamName, players: [], logo: null, captain: message.author.id });
    return message.reply(`✅ Team **${teamName}** created!\nUse: \`!add-player @User CoCTag\` to add ${event.size} player(s)`);
  }

  if (message.content.startsWith('!add-player ')) {
    const event = getEvent();
    if (!event) return message.reply('❌ No active registration here.');
    const now = new Date();
    if (now < event.regOpen || now >= event.regClose) {
      return message.reply('❌ Registration is not open right now.');
    }
    const args = message.content.split(' ');
    const userMention = args[1];
    const cocTag = args[2];
    if (!userMention || !cocTag) return message.reply('Usage: `!add-player @SpaceCaptain #ABC123`');
    const team = event.teams.find(t => t.captain === message.author.id);
    if (!team) return message.reply('❌ Create a team first: `!register-team YourTeamName`');
    if (team.players.length >= event.size) {
      return message.reply(`⚠️ Team is full (${event.size}/${event.size})! Use \`!replace-player\` instead.`);
    }
    if (!userMention.startsWith('<@') || !cocTag.startsWith('#')) {
      return message.reply('❌ Wrong format: `!add-player @User #ABC123`');
    }
    const userId = userMention.replace(/[<@!>]/g, '');
    for (const t of event.teams) {
      if (t.players.some(p => p.discordId === userId)) {
        return message.reply('❌ That player is already registered in another team!');
      }
    }
    team.players.push({ discord: userMention, discordId: userId, tag: cocTag });
    return message.reply(`✅ Added ${userMention} — **${team.players.length}/${event.size}** in **${team.name}**!${team.players.length === event.size ? ' ✅ TEAM FULL!' : ''}`);
  }

  if (message.content.startsWith('!replace-player ')) {
    const event = getEvent();
    if (!event) return message.reply('❌ No active event.');
    const now = new Date();
    if (now >= event.regClose) return message.reply('🔒 Registration closed.');
    const args = message.content.split(' ');
    const oldMention = args[1];
    const newMention = args[2];
    const newTag = args[3];
    if (!oldMention || !newMention || !newTag) {
      return message.reply('Usage: `!replace-player @OldPlayer @NewPlayer #ABC123`');
    }
    const team = event.teams.find(t => t.captain === message.author.id);
    if (!team) return message.reply('❌ You don\'t own a team here.');
    const oldId = oldMention.replace(/[<@!>]/g, '');
    const oldIndex = team.players.findIndex(p => p.discordId === oldId);
    if (oldIndex === -1) return message.reply('❌ That player isn\'t on your team.');
    const newId = newMention.replace(/[<@!>]/g, '');
    if (team.players.some(p => p.discordId === newId)) return message.reply('❌ That player is already on your team!');
    for (const t of event.teams) {
      if (t.players.some(p => p.discordId === newId)) return message.reply('❌ That player is already in another team!');
    }
    const removed = team.players.splice(oldIndex, 1)[0];
    team.players.push({ discord: newMention, discordId: newId, tag: newTag });
    return message.reply(`✅ Swapped!\n❌ Removed: ${removed.discord}\n✅ Added: ${newMention}`);
  }

  if (message.content.startsWith('!remove-player ')) {
    const event = getEvent();
    if (!event) return message.reply('❌ No active event.');
    const now = new Date();
    if (now >= event.regClose) return message.reply('🔒 Registration closed.');
    const userMention = message.content.split(' ')[1];
    if (!userMention) return message.reply('Usage: `!remove-player @PlayerName`');
    const team = event.teams.find(t => t.captain === message.author.id);
    if (!team) return message.reply('❌ You don\'t own a team here.');
    const userId = userMention.replace(/[<@!>]/g, '');
    const idx = team.players.findIndex(p => p.discordId === userId);
    if (idx === -1) return message.reply('❌ That player isn\'t on your team.');
    if (team.players.length === event.size) {
      return message.reply(`⚠️ Can't remove — team is full (${event.size}/${event.size}).\nUse: \`!replace-player @Old @New #Tag\` instead.`);
    }
    team.players.splice(idx, 1);
    return message.reply(`✅ Removed ${userMention} — **${team.players.length}/${event.size}** players remaining`);
  }

  if (message.content === '!cancel-team') {
    const event = getEvent();
    if (!event) return message.reply('❌ No active event.');
    const now = new Date();
    if (now >= event.regClose) return message.reply('🔒 Registration closed.');
    const teamIndex = event.teams.findIndex(t => t.captain === message.author.id);
    if (teamIndex === -1) return message.reply('❌ You don\'t have a team to cancel.');
    const teamName = event.teams[teamIndex].name;
    event.teams.splice(teamIndex, 1);
    return message.reply(`🗑️ Team **${teamName}** has been cancelled.`);
  }

  if (message.content.startsWith('!set-team-logo ')) {
    const event = getEvent();
    if (!event) return message.reply('❌ No active event.');
    const logoUrl = message.content.slice(15).trim();
    if (!logoUrl) return message.reply('Usage: `!set-team-logo <image-url>`');
    const team = event.teams.find(t => t.captain === message.author.id);
    if (!team) return message.reply('❌ Create a team first.');
    team.logo = logoUrl;
    return message.reply('✅ Team logo saved!');
  }
});

client.on('interactionCreate', async interaction => {
  if (interaction.isChatInputCommand()) {
    if (interaction.commandName === 'create-event') {
      const modal = new ModalBuilder()
        .setCustomId('event-form')
        .setTitle('Create New Event');

      const eventName = new TextInputBuilder()
        .setCustomId('event_name')
        .setLabel('Event Name')
        .setStyle(TextInputStyle.Short)
        .setRequired(true);

      const format = new TextInputBuilder()
        .setCustomId('format')
        .setLabel('Format: 1v1 / 2v2 / 3v3 / 5v5')
        .setStyle(TextInputStyle.Short)
        .setRequired(true)
        .setPlaceholder('Type one: 1v1, 2v2, 3v3, 5v5');

      const townHall = new TextInputBuilder()
        .setCustomId('town_hall')
        .setLabel('Minimum Town Hall')
        .setStyle(TextInputStyle.Short)
        .setRequired(true);

      const regOpen = new TextInputBuilder()
        .setCustomId('reg_open')
        .setLabel('Registration Opens (YYYY-MM-DD HH:MM UTC)')
        .setStyle(TextInputStyle.Short)
        .setRequired(true);

      const regClose = new TextInputBuilder()
        .setCustomId('reg_close')
        .setLabel('Registration Closes (YYYY-MM-DD HH:MM UTC)')
        .setStyle(TextInputStyle.Short)
        .setRequired(true);

      modal.addComponents(
        new ActionRowBuilder().addComponents(eventName),
        new ActionRowBuilder().addComponents(format),
        new ActionRowBuilder().addComponents(townHall),
        new ActionRowBuilder().addComponents(regOpen),
        new ActionRowBuilder().addComponents(regClose)
      );

      await interaction.showModal(modal);
    }
  }

  if (interaction.isModalSubmit()) {
    if (interaction.customId === 'event-form') {
      await interaction.deferReply();
      
      const name = interaction.fields.getTextInputValue('event_name');
      const format = interaction.fields.getTextInputValue('format').toLowerCase().trim();
      const th = interaction.fields.getTextInputValue('town_hall');
      const regOpenStr = interaction.fields.getTextInputValue('reg_open');
      const regCloseStr = interaction.fields.getTextInputValue('reg_close');

      const validFormats = { '1v1':1, '2v2':2, '3v3':3, '5v5':5 };
      if (!validFormats[format]) {
        return interaction.editReply({ content: '❌ Invalid format! Use: 1v1, 2v2, 3v3, or 5v5' });
      }

      const regOpen = new Date(regOpenStr + ' UTC');
      const regClose = new Date(regCloseStr + ' UTC');
      const eventId = Date.now().toString();

      const embed = new EmbedBuilder()
        .setTitle(`🏆 Event Created: ${name}`)
        .addFields(
          { name: 'Format', value: format, inline: true },
          { name: 'Minimum TH', value: `TH ${th}`, inline: true },
          { name: 'Registration Opens', value: regOpenStr + ' UTC' },
          { name: 'Registration Closes', value: regCloseStr + ' UTC' },
          { name: 'Status', value: '⏳ Registration not yet open' },
          { name: 'How to Register', value: 'Click the button below!\n`!register-team TeamName`\n`!add-player @Player CoCTag`' },
          { name: 'Admin Tip', value: 'Set event logo: `!event-logo <image-url>`' }
        )
        .setColor(0x3498db);

      const now = new Date();
      const showButton = now >= regOpen && now < regClose;
      const components = showButton ? [
        new ActionRowBuilder().addComponents(
          new ButtonBuilder()
            .setCustomId(`register_${eventId}`)
            .setLabel('📋 Register Here')
            .setStyle(ButtonStyle.Success)
        )
      ] : [];

      const reply = await interaction.editReply({ embeds: [embed], components });
      const msg = await reply.fetch();

      events.set(eventId, {
        id: eventId,
        name,
        format,
        size: validFormats[format],
        th,
        regOpen,
        regClose,
        messageId: msg.id,
        channelId: interaction.channelId,
        buttonShown: showButton,
        buttonRemoved: false,
        teams: [],
        rounds: [],
        eventLogo: null
      });

      console.log(`✅ Event created: ${name} (${format})`);
    }
  }

  if (interaction.isButton()) {
    if (interaction.customId.startsWith('register_')) {
      await interaction.reply({
        content: '**📋 Registration Instructions:**\n\n1️⃣ Create your team:\n`!register-team YourTeamName`\n\n2️⃣ Add each player:\n`!add-player @PlayerName #CoCTag`\n\n3️⃣ Repeat until all slots are filled!',
        ephemeral: true
      });
    }
  }
});
// ═══════════════════════════════════════════
// PHASE 2: TEAM CHANNELS, ROLES & MATCHES
// ═══════════════════════════════════════════

// Helper: Get event by channel ID
function getEventByChannel(channelId) {
  return Array.from(events.values()).find(e => 
    e.teamChannels && Object.values(e.teamChannels).includes(channelId)
  );
}

// ─── ADMIN: Start Event → Create all roles + channels ───
client.on('messageCreate', async message => {
  if (message.author.bot) return;
  
  function getEvent() {
    return Array.from(events.values()).find(e => e.channelId === message.channelId);
  }

  if (message.content === '!start-event') {
    if (!message.member.permissions.has(PermissionFlagsBits.Administrator)) {
      return message.reply('❌ Only admins can start the event.');
    }
    const event = getEvent();
    if (!event) return message.reply('❌ No active event here.');
    if (event.teams.length === 0) return message.reply('❌ No teams registered yet!');

    const statusMsg = await message.reply('🔄 Setting up event... please wait...');
    
    try {
      const guild = message.guild;
      event.teamRoles = {};
      event.teamChannels = {};
      event.matchChannels = {};

      // Create main category
      const category = await guild.channels.create({
        name: `🏆 ${event.name}`,
        type: 4, // GUILD_CATEGORY
        reason: 'Event auto-setup'
      });
      event.categoryId = category.id;

      // ─── Create role + channel for each team ───
      for (const team of event.teams) {
        // Create role
        const role = await guild.roles.create({
          name: `🎮 ${team.name}`,
          color: 0x3498db,
          reason: `Team role for ${event.name}`
        });
        team.roleId = role.id;
        event.teamRoles[team.name] = role.id;

        // Create private text channel
        const teamChannel = await guild.channels.create({
          name: team.name.toLowerCase().replace(/\s+/g, '-'),
          type: 0, // GUILD_TEXT
          parent: category.id,
          permissionOverwrites: [
            { id: guild.id, deny: ['ViewChannel'] },
            { id: role.id, allow: ['ViewChannel', 'SendMessages', 'ReadMessageHistory'] },
            { id: message.author.id, allow: ['ViewChannel', 'SendMessages', 'ReadMessageHistory'] },
            { id: client.user.id, allow: ['ViewChannel', 'SendMessages', 'ReadMessageHistory'] }
          ],
          reason: `Team channel for ${team.name}`
        });
        team.channelId = teamChannel.id;
        event.teamChannels[team.name] = teamChannel.id;

        // Assign role to all team members
        for (const player of team.players) {
          try {
            const member = await guild.members.fetch(player.discordId);
            if (member) await member.roles.add(role.id);
          } catch (e) {
            console.log(`⚠️ Could not find/assign role to ${player.discord}`);
          }
        }

        // Welcome message in team channel
        await teamChannel.send({
          embeds: [new EmbedBuilder()
            .setTitle(`👋 Welcome — ${team.name}!`)
            .setDescription(`This is your team's private channel.\n\n**Captain:** ${team.players.find(p => p.discordId === team.captain)?.discord || 'Unknown'}\n**Players:** ${team.players.length}/${event.size}\n\nGood luck in the event! 🏆`)
            .setColor(0x2ecc71)
          ]
        });
      }

      // ─── Create Match Channels for first round ───
      if (event.teams.length >= 2) {
        const matchCategory = await guild.channels.create({
          name: `⚔️ Match Channels`,
          type: 4,
          parent: category.id,
          reason: 'Match channels category'
        });

        for (let i = 0; i < event.teams.length - 1; i += 2) {
          const teamA = event.teams[i];
          const teamB = event.teams[i + 1];
          const matchName = `${teamA.name}-vs-${teamB.name}`.toLowerCase().replace(/\s+/g, '-');

          const matchChannel = await guild.channels.create({
            name: matchName,
            type: 0,
            parent: matchCategory.id,
            permissionOverwrites: [
              { id: guild.id, deny: ['ViewChannel'] },
              { id: teamA.roleId, allow: ['ViewChannel', 'SendMessages'] },
              { id: teamB.roleId, allow: ['ViewChannel', 'SendMessages'] },
              { id: message.author.id, allow: ['ViewChannel', 'SendMessages'] },
              { id: client.user.id, allow: ['ViewChannel', 'SendMessages'] }
            ]
          });
          event.matchChannels[`${teamA.name}_${teamB.name}`] = matchChannel.id;

          // Match info message
          await matchChannel.send({
            embeds: [new EmbedBuilder()
              .setTitle(`⚔️ MATCH: ${teamA.name} vs ${teamB.name}`)
              .setDescription('Discuss your attack times here. Report results with:\n`!report-win @WinningTeam`')
              .addFields(
                { name: teamA.name, value: teamA.players.map(p => p.discord).join('\n'), inline: true },
                { name: '⏰ Deadline', value: 'Check schedule', inline: true },
                { name: teamB.name, value: teamB.players.map(p => p.discord).join('\n'), inline: true }
              )
              .setColor(0xff9900)
            ]
          });
        }
      }

      event.isStarted = true;
      await statusMsg.edit(`✅ **EVENT LAUNCHED!**\n\n📂 Category, roles & channels created for all ${event.teams.length} teams.\n⚔️ Match channels are ready!\n\nCheck your server — you should see the new category! 🎉`);
      console.log(`✅ Event started: ${event.name}`);
    } catch (err) {
      console.error('Start event error:', err);
      await statusMsg.edit('❌ Something went wrong. Make sure I have permission to Manage Channels & Roles!');
    }
  }

  // ─── Captain reports win ───
  if (message.content.startsWith('!report-win ')) {
    const event = getEventByChannel(message.channel.id) || getEvent();
    if (!event) return message.reply('❌ No active event found.');
    
    const mentioned = message.mentions.roles.first() || message.mentions.users.first();
    if (!mentioned) return message.reply('Usage: `!report-win @TeamName`');
    
    const winningTeam = event.teams.find(t => 
      t.roleId === mentioned.id || t.name.toLowerCase() === mentioned.name?.toLowerCase()
    );
    if (!winningTeam) return message.reply('❌ Could not find that team. Try mentioning the @Team role.');

    const captain = winningTeam.players.find(p => p.discordId === winningTeam.captain);
    if (message.author.id !== winningTeam.captain && !message.member.permissions.has(PermissionFlagsBits.Administrator)) {
      return message.reply('❌ Only the team captain or an admin can report results.');
    }

    const logChannel = message.guild.channels.cache.find(c => 
      c.name.includes('results') || c.name.includes('bracket')
    ) || message.channel;

    const confirmEmbed = new EmbedBuilder()
      .setTitle('🏆 Result Reported')
      .addFields(
        { name: 'Winner', value: winningTeam.name, inline: true },
        { name: 'Reported By', value: `<@${message.author.id}>`, inline: true },
        { name: 'Confirmed', value: '✅ Awaiting verification from opponent...' }
      )
      .setColor(0x22c55e);

    await logChannel.send({ embeds: [confirmEmbed] });
    return message.reply(`✅ Result recorded! **${winningTeam.name}** reported the win. Ask the other captain to confirm or an admin to verify.`);
  }

  // ─── Set Reminder ───
  if (message.content === '!remind 24h' || message.content === '!remind 1h') {
    if (!message.member.permissions.has(PermissionFlagsBits.Administrator)) {
      return message.reply('❌ Admin only.');
    }
    const event = getEvent();
    if (!event) return message.reply('❌ No active event.');
    
    const time = message.content === '!remind 24h' ? '24 hours' : '1 hour';
    event.teams.forEach(async team => {
      if (team.channelId) {
        try {
          const ch = await client.channels.fetch(team.channelId);
          await ch.send(`⏰ **REMINDER — ${time} left!**\nGet your attacks done and report results on time! Good luck! 💪`);
        } catch (e) {}
      }
    });
    return message.reply(`✅ Reminder sent to all team channels: ${time} until deadline!`);
  }

  // ─── Cleanup Event ───
  if (message.content === '!end-event-cleanup') {
    if (!message.member.permissions.has(PermissionFlagsBits.Administrator)) {
      return message.reply('❌ Admin only.');
    }
    const event = getEvent();
    if (!event) return message.reply('❌ No active event.');
    
    const confirmMsg = await message.reply('⚠️ This will DELETE all team roles, channels and the category. Type `YES DELETE` to confirm.');
    const collector = message.channel.createMessageCollector({ time: 30000 });
    collector.on('collect', async m => {
      if (m.content === 'YES DELETE' && m.author.id === message.author.id) {
        collector.stop();
        message.reply('🗑️ Cleaning up...');
        try {
          // Delete match channels
          for (const chId of Object.values(event.matchChannels || {})) {
            try { await client.channels.delete(chId); } catch (e) {}
          }
          // Delete team channels
          for (const chId of Object.values(event.teamChannels || {})) {
            try { await client.channels.delete(chId); } catch (e) {}
          }
          // Delete team roles
          for (const roleId of Object.values(event.teamRoles || {})) {
            try { await message.guild.roles.delete(roleId); } catch (e) {}
          }
          // Delete category
          if (event.categoryId) {
            try { await client.channels.delete(event.categoryId); } catch (e) {}
          }
          events.delete(event.id);
          await message.reply('✅ Event cleaned up — all channels & roles removed!');
        } catch (e) {
          console.error('Cleanup error:', e);
          message.reply('❌ Some items may need manual deletion.');
        }
      }
    });
  }
});
// ═══════════════════════════════════════════
// PHASE 3: BRACKET PROGRESSION, SCHEDULE & AUTO-REMINDERS
// ═══════════════════════════════════════════

// ─── Helper: Get current round index ───
function getCurrentRound(event) {
  const now = new Date();
  for (let i = 0; i < event.rounds.length; i++) {
    if (!event.rounds[i].end || now < event.rounds[i].end) return i;
  }
  return event.rounds.length - 1;
}

// ─── Auto-reminder checker (runs every hour) ───
setInterval(() => {
  const now = new Date();
  events.forEach(async event => {
    if (!event.rounds) return;
    
    for (const round of event.rounds) {
      if (!round.start || !round.end) continue;
      
      const msToStart = round.start - now;
      const msToEnd = round.end - now;
      
      // 24h before round starts
      if (msToStart > 0 && msToStart <= 86400000 && !round.reminded24h) {
        round.reminded24h = true;
        event.teams.forEach(async team => {
          if (team.channelId) {
            try {
              const ch = await client.channels.fetch(team.channelId);
              await ch.send(`⏰ **24-HOUR WARNING — ${round.name} starts tomorrow!**\nGet your attacks ready — good luck! 💪`);
            } catch (e) {}
          }
        });
      }
      
      // 1h before deadline
      if (msToEnd > 0 && msToEnd <= 3600000 && !round.reminded1h) {
        round.reminded1h = true;
        event.teams.forEach(async team => {
          if (team.channelId) {
            try {
              const ch = await client.channels.fetch(team.channelId);
              await ch.send(`⏰ **FINAL WARNING — ${round.name} ends in 1 HOUR!**\nReport your results NOW if you haven't! ⚔️`);
            } catch (e) {}
          }
        });
      }
    }
  });
}, 3600000); // Check every hour

// ─── PHASE 3 COMMANDS ───
client.on('messageCreate', async message => {
  if (message.author.bot) return;
  
  function getEvent() {
    return Array.from(events.values()).find(e => e.channelId === message.channelId);
  }

  // ─── Show Schedule ───
  if (message.content === '!schedule') {
    const event = getEvent();
    if (!event) return message.reply('❌ No active event here.');
    if (!event.rounds || event.rounds.length === 0) {
      return message.reply('❌ No rounds set. Use `!add-round Quarter Semi Final` first.');
    }
    
    const embed = new EmbedBuilder()
      .setTitle(`📅 Schedule — ${event.name}`)
      .setColor(0x3498db);
    
    event.rounds.forEach((round, i) => {
      const start = round.start ? round.start.toISOString().slice(0,10) : 'Not set';
      const end = round.end ? round.end.toISOString().slice(0,10) : 'Not set';
      const status = round.start && round.end 
        ? (new Date() < round.start ? '⏳ Upcoming' : new Date() < round.end ? '🔥 LIVE' : '✅ Complete')
        : '⏳ Not scheduled';
      embed.addFields({
        name: `${i + 1}. ${round.name} ${status}`,
        value: `Starts: ${start}\nEnds: ${end}`,
        inline: false
      });
    });
    
    return message.reply({ embeds: [embed] });
  }

  // ─── Show Bracket ───
  if (message.content === '!bracket-full') {
    const event = getEvent();
    if (!event) return message.reply('❌ No active event here.');
    
    const embed = new EmbedBuilder()
      .setTitle(`🏆 FULL BRACKET — ${event.name}`)
      .setDescription(`**Format:** ${event.format}\n**Teams:** ${event.teams.length}`)
      .setColor(0xf1c40f);
    
    // Teams list
    if (event.teams.length > 0) {
      let teamsText = '';
      event.teams.forEach((t, i) => {
        teamsText += `${i + 1}. **${t.name}**\n`;
      });
      embed.addFields({ name: '📋 Registered Teams', value: teamsText });
    }
    
    // Rounds/Schedule
    if (event.rounds && event.rounds.length > 0) {
      let roundsText = '';
      event.rounds.forEach((r, i) => {
        const start = r.start ? r.start.toISOString().slice(0,10) : 'TBD';
        const end = r.end ? r.end.toISOString().slice(0,10) : 'TBD';
        roundsText += `**${i + 1}. ${r.name}:** ${start} → ${end}\n`;
      });
      embed.addFields({ name: '📅 Tournament Schedule', value: roundsText });
    }
    
    // Matchups
    if (event.teams.length >= 2) {
      let matchesText = '';
      for (let i = 0; i < event.teams.length - 1; i += 2) {
        const a = event.teams[i];
        const b = event.teams[i + 1];
        matchesText += `⚔️ **${a.name}** vs **${b.name}**\n`;
      }
      embed.addFields({ name: '⚔️ First Round Matchups', value: matchesText || 'Waiting for teams...' });
    }
    
    return message.reply({ embeds: [embed] });
  }

  // ─── Admin: Advance Winner ───
  if (message.content.startsWith('!advance-winner ')) {
    if (!message.member.permissions.has(PermissionFlagsBits.Administrator)) {
      return message.reply('❌ Admin only.');
    }
    const event = getEvent();
    if (!event) return message.reply('❌ No active event.');
    
    const mentioned = message.mentions.roles.first() || message.mentions.users.first();
    if (!mentioned) return message.reply('Usage: `!advance-winner @WinningTeam`');
    
    const winner = event.teams.find(t => 
      t.roleId === mentioned.id || t.name.toLowerCase() === mentioned.name?.toLowerCase()
    );
    if (!winner) return message.reply('❌ Team not found.');
    
    return message.reply(`✅ **${winner.name}** recorded as winner!\n\n📌 Full bracket progression coming in Phase 4 — for now, manually announce the winner and set up the next round!\n\nNext round: \`!set-dates "Round Name" YYYY-MM-DD YYYY-MM-DD\``);
  }

  // ─── Player Help ───
  if (message.content === '!event-help') {
    const helpEmbed = new EmbedBuilder()
      .setTitle('📋 Event Player Guide')
      .setColor(0x3498db)
      .addFields(
        { name: 'Create Team', value: '`!register-team TeamName`', inline: false },
        { name: 'Add Player', value: '`!add-player @Player CoCTag`', inline: false },
        { name: 'Remove Player', value: '`!remove-player @Player`', inline: false },
        { name: 'Replace Player', value: '`!replace-player @Old @New CoCTag`', inline: false },
        { name: 'Set Team Logo', value: '`!set-team-logo <image-url>`', inline: false },
        { name: 'Cancel Team', value: '`!cancel-team`', inline: false },
        { name: 'See Bracket', value: '`!bracket-full`', inline: false },
        { name: 'See Schedule', value: '`!schedule`', inline: false },
        { name: 'Report Win', value: '`!report-win @TeamName`', inline: false }
      );
    return message.reply({ embeds: [helpEmbed] });
  }

  // ─── Admin Help ───
  if (message.content === '!manage-help') {
    if (!message.member.permissions.has(PermissionFlagsBits.Administrator)) {
      return message.reply('❌ Admin only.');
    }
    const adminEmbed = new EmbedBuilder()
      .setTitle('⚙️ Event Admin Commands')
      .setColor(0xe74c3c)
      .addFields(
        { name: 'Create Event', value: '`/create-event` — modal form', inline: false },
        { name: 'Set Event Logo', value: '`!event-logo <image-url>`', inline: false },
        { name: 'Set Round Names', value: '`!add-round Quarter Semi Final`', inline: false },
        { name: 'Set Round Dates', value: '`!set-dates "Round Name" YYYY-MM-DD YYYY-MM-DD`', inline: false },
        { name: 'View Bracket', value: '`!bracket-full`', inline: false },
        { name: 'View Schedule', value: '`!schedule`', inline: false },
        { name: 'START EVENT', value: '`!start-event` — creates channels & roles', inline: false },
        { name: 'Send Reminder', value: '`!remind 24h` or `!remind 1h`', inline: false },
        { name: 'Advance Winner', value: '`!advance-winner @WinningTeam`', inline: false },
        { name: 'End & Cleanup', value: '`!end-event-cleanup` — deletes all channels & roles', inline: false }
      );
    return message.reply({ embeds: [adminEmbed] });
  }
});
// ═══════════════════════════════════════════
// BASE SEARCH & LEGEND1-BASES COMMANDS
// ═══════════════════════════════════════════
client.on('interactionCreate', async interaction => {
  if (!interaction.isChatInputCommand()) return;

  if (interaction.commandName === 'base-search') {
    await interaction.deferReply();
    
    const th = interaction.options.getString('townhall');
    const league = interaction.options.getString('league');
    const condition = interaction.options.getString('condition');
    const purpose = interaction.options.getString('purpose');

    const searchQuery = encodeURIComponent(`${th} ${league} ${condition} ${purpose} Clash of Clans base`);
    const youtubeLink = `https://www.youtube.com/results?search_query=${searchQuery}`;

    const embed = new EmbedBuilder()
      .setTitle(`🔍 Click to search YouTube directly`)
      .setDescription(`**Search:** ${th} · ${league} · ${condition} · ${purpose}\n\n👉 **[Click here to see results →](${youtubeLink})**\n\nYouTube will open with all matching bases!`)
      .setColor(0xffcc00)
      .setFooter({ text: 'Direct search — fresh results every time!' });

    await interaction.editReply({ embeds: [embed] });
  }

  if (interaction.commandName === 'legend1-bases') {
    await interaction.deferReply();
    
    const style = interaction.options.getString('style');
    const searchQuery = encodeURIComponent(`TH19 Legend 1 ${style} base with army link 2026 Clash of Clans`);
    const youtubeLink = `https://www.youtube.com/results?search_query=${searchQuery}`;

    const embed = new EmbedBuilder()
      .setTitle(`🏅 Legend 1 Bases + Army Links`)
      .setDescription(`**Looking for:** TH19 · Legend 1 · ${style}\n\n👉 **[Click here → See all videos](${youtubeLink})**\n\n📋 Check each video description — creators put army links there!`)
      .setColor(0xffd700)
      .setFooter({ text: '💡 Tip: Look for "Army Link" in the video description' });

    await interaction.editReply({ embeds: [embed] });
  }

  if (interaction.commandName === 'base') {
    const category = interaction.options.getString('category');
    const filePath = `${category}.txt`;
    
    try {
      const content = fs.readFileSync(filePath, 'utf8');
      const links = content.trim().split('\n').filter(l => l.trim() !== '');
      
      if (links.length === 0) {
        return interaction.reply(`❌ No bases found in ${category.toUpperCase()}!`);
      }
      
      const randomLink = links[Math.floor(Math.random() * links.length)];
      interaction.reply(`**🎲 Random ${category.toUpperCase()} Base:**\n${randomLink}`);
    } catch (err) {
      interaction.reply(`❌ Can't find that category!`);
    }
  }
});

// ─── Player help command ───
client.on('messageCreate', async message => {
  if (message.author.bot) return;
  
  if (message.content === '!base-help') {
    const helpEmbed = new EmbedBuilder()
      .setTitle('🔍 Base Search Guide')
      .setColor(0xffcc00)
      .addFields(
        { name: '/base-search', value: 'Find bases on YouTube instantly!\n\n**Town Hall:** TH17 / TH18 / TH19\n**League:** Legend 1 / Legend 2 / Legend 3 / CWL / War League\n**Condition:** Unburnt = Fresh & unused\nReborn = Old shape, new defenses\nAny = No preference\n**Purpose:** Anti 3 Star / Trophy / Farming', inline: false }
      );
    return message.reply({ embeds: [helpEmbed] });
  }
});
// Get a random base
client.on('messageCreate', async message => {
  if (!message.content.startsWith('!base')) return;
  if (message.author.bot) return;

  const args = message.content.split(' ');
  const category = args[1];

  if (!category) {
    return message.reply(`❌ Usage: !base [category]\nAvailable: ${CATEGORIES.join(', ')}`);
  }

  if (!CATEGORIES.includes(category)) {
    return message.reply(`❌ Invalid category.\nAvailable: ${CATEGORIES.join(', ')}`);
  }

  const bases = loadBases(category);
  if (bases.length === 0) {
    return message.reply(`❌ No bases in ${category} yet!`);
  }

  const randomBase = bases[Math.floor(Math.random() * bases.length)];
  message.reply(`🏠 **TH19 Base — ${category.toUpperCase()}:**\n${randomBase}`);
});

// Add bases
client.on('messageCreate', async message => {
  if (!message.content.startsWith('!addbases')) return;
  if (message.author.bot) return;

  const args = message.content.split(' ');
  const category = args[1];
  const links = args.slice(2).join(' ').split(/\s+/);

  if (!category || !CATEGORIES.includes(category)) {
    return message.reply(`❌ Usage: !addbases [category] [links...]\nAvailable: ${CATEGORIES.join(', ')}`);
  }

  const validLinks = links.filter(link => link.trim() !== '');
  if (validLinks.length === 0) {
    return message.reply('❌ Please paste some links!');
  }

  const filePath = path.join(__dirname, `${category}.txt`);
  const existing = loadBases(category);
  const allLinks = [...existing, ...validLinks].join('\n');
  
  fs.writeFileSync(filePath, allLinks + '\n');
  message.reply(`✅ Added **${validLinks.length}** bases to ${category}! Total: **${existing.length + validLinks.length}**`);
});

client.login(process.env.DISCORD_TOKEN);
