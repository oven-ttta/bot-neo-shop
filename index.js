require('dotenv').config();

const fs = require('node:fs');
const path = require('node:path');
const {
  Client,
  Collection,
  Events,
  GatewayIntentBits,
  MessageFlags,
  Partials,
  ActivityType,
} = require('discord.js');

const tickets = require('./src/handlers/tickets');
const verify = require('./src/handlers/verify');
const store = require('./src/utils/store');
const { startDashboard } = require('./src/web/server');

if (!process.env.DISCORD_TOKEN) {
  console.error('❌ ไม่พบ DISCORD_TOKEN — คัดลอก .env.example เป็น .env แล้วใส่โทเคนก่อนครับ');
  process.exit(1);
}

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
  ],
  partials: [Partials.Channel, Partials.GuildMember],
});

/* ---------------------------------------------------------------- commands */

client.commands = new Collection();
const commandsPath = path.join(__dirname, 'src', 'commands');

for (const file of fs.readdirSync(commandsPath).filter((f) => f.endsWith('.js'))) {
  const command = require(path.join(commandsPath, file));
  if (command?.data && command?.execute) {
    client.commands.set(command.data.name, command);
  } else {
    console.warn(`⚠️  ข้ามไฟล์ ${file} — ต้อง export ทั้ง data และ execute`);
  }
}

/* ------------------------------------------------------------------ events */

client.once(Events.ClientReady, (readyClient) => {
  console.log(`✅ ล็อกอินสำเร็จในชื่อ ${readyClient.user.tag}`);
  console.log(`   โหลดคำสั่ง ${client.commands.size} คำสั่ง • อยู่ใน ${readyClient.guilds.cache.size} เซิร์ฟเวอร์`);

  readyClient.user.setPresence({
    activities: [{ name: 'ระบบตั๋ว & ยืนยันตัวตน', type: ActivityType.Watching }],
    status: 'online',
  });

  startDashboard(readyClient);
});

client.on(Events.InteractionCreate, async (interaction) => {
  try {
    if (interaction.isChatInputCommand()) {
      const command = client.commands.get(interaction.commandName);
      if (!command) return;
      return await command.execute(interaction);
    }

    if (interaction.isButton()) {
      const namespace = interaction.customId.split(':')[0];
      if (namespace === 'ticket') return await tickets.handleButton(interaction);
      if (namespace === 'verify') return await verify.handleButton(interaction);
      return;
    }

    if (interaction.isStringSelectMenu()) {
      const namespace = interaction.customId.split(':')[0];
      if (namespace === 'ticket') return await tickets.handleSelect(interaction);
      return;
    }

    if (interaction.isModalSubmit()) {
      const namespace = interaction.customId.split(':')[0];
      if (namespace === 'ticket') return await tickets.handleModal(interaction);
      if (namespace === 'verify') return await verify.handleModal(interaction);
    }
  } catch (error) {
    console.error('[interaction] เกิดข้อผิดพลาด:', error);

    const payload = { content: '❌ เกิดข้อผิดพลาดในการทำงาน กรุณาลองใหม่หรือแจ้งทีมงาน', flags: MessageFlags.Ephemeral };
    if (interaction.isRepliable()) {
      await (interaction.replied || interaction.deferred
        ? interaction.followUp(payload)
        : interaction.reply(payload)
      ).catch(() => null);
    }
  }
});

client.on(Events.GuildMemberAdd, (member) => {
  verify.onGuildMemberAdd(member).catch((error) => console.error('[verify] onGuildMemberAdd:', error));
});

// ถ้ามีคนลบห้องตั๋วเองด้วยมือ ให้ล้างข้อมูลออกจาก store
client.on(Events.ChannelDelete, (channel) => {
  store.removeTicket(channel.id);
});

/* ------------------------------------------------------------------ safety */

process.on('unhandledRejection', (error) => console.error('[unhandledRejection]', error));
process.on('uncaughtException', (error) => console.error('[uncaughtException]', error));

client.login(process.env.DISCORD_TOKEN);
