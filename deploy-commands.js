const { REST, Routes } = require('discord.js');
require('dotenv').config();

const CLIENT_ID = '1572709212319121488'
const GUILD_ID = '1572743253680464002';  

const rest = new REST({ version: '10' }).setToken(process.env.DISCORD_TOKEN);
async function setup() {
  try {
    console.log('Deleting old commands...');
    await rest.put(Routes.applicationGuildCommands(CLIENT_ID, GUILD_ID), { body: [] });
    console.log('Re-registering...');
    await rest.put(
      Routes.applicationGuildCommands(CLIENT_ID, GUILD_ID),
      {
        body: [
          { name: 'create-event', description: 'Create a new CoC event' },
          {
            name: 'base-search',
            description: 'Search for Clash of Clans bases on YouTube',
            options: [
              {
                name: 'townhall',
                type: 3,
                description: 'Which Town Hall level?',
                required: true,
                choices: [
                  { name: 'TH17', value: 'TH17' },
                  { name: 'TH18', value: 'TH18' },
                  { name: 'TH19', value: 'TH19' }
                ]
              },
              {
                name: 'league',
                type: 3,
                description: 'Which league is this base for?',
                required: true,
                choices: [
                  { name: 'Legend 1', value: 'Legend 1' },
                  { name: 'Legend 2', value: 'Legend 2' },
                  { name: 'Legend 3', value: 'Legend 3' },
                  { name: 'CWL', value: 'CWL' },
                  { name: 'War League', value: 'War League' }
                ]
              },
              {
                name: 'condition',
                type: 3,
                description: 'Base condition — Unburnt = Fresh, Reborn = Updated design',
                required: true,
                choices: [
                  { name: '✨ Unburnt (Fresh & Unused)', value: 'Unburnt' },
                  { name: '♻️ Reborn (Old shape, new defenses)', value: 'Reborn' },
                  { name: 'Any — show me everything', value: 'Any' }
                ]
              },
              {
                name: 'purpose',
                type: 3,
                description: 'What is this base used for?',
                required: true,
                choices: [
                  { name: '⚔️ Anti 3 Star', value: 'Anti 3 Star' },
                  { name: '🏆 Trophy Base', value: 'Trophy Base' },
                  { name: '💰 Farming Base', value: 'Farming Base' }
                ]
              }
            ]
          },
          {
            name: 'legend1-bases',
            description: 'Find TH19 Legend 1 bases + army links',
            options: [
              {
                name: 'style',
                type: 3,
                description: 'What kind of base?',
                required: true,
                choices: [
                  { name: '🔥 Unburnt (Fresh)', value: 'Unburnt' },
                  { name: '♻️ Reborn (Updated)', value: 'Reborn' },
                  { name: '⚔️ Anti 3 Star', value: 'Anti 3 Star' },
                  { name: '🏆 Trophy Base', value: 'Trophy Base' }
                ]
              }
            ]
          }
        ]
      }
    );
    console.log('✅ Done! Wait 1 minute, then try /create-event');
  } catch (error) {
    console.error(error);
  }
}
setup();

