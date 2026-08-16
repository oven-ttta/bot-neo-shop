/**
 * สคริปต์ตั้งค่าเซิร์ฟเวอร์อัตโนมัติ (รันครั้งเดียวตอนเริ่มต้น)
 *
 *   node setup-server.js
 *
 * - สร้างยศ: ยืนยันแล้ว / ยังไม่ยืนยัน / ทีมงาน
 * - สร้างหมวดหมู่ + ห้อง: เปิดตั๋ว, ยืนยันตัวตน, ห้อง log
 * - เขียน ID ทั้งหมดลง config.json ให้อัตโนมัติ
 * - ส่งแผงเปิดตั๋ว / แผงยืนยันตัวตน ลงห้องที่สร้างใหม่
 *
 * รันซ้ำได้ — ถ้ามียศ/ห้องชื่อเดิมอยู่แล้วจะใช้ตัวเดิมแทนการสร้างซ้ำ
 */
require('dotenv').config();

const fs = require('node:fs');
const path = require('node:path');
const { Client, GatewayIntentBits, ChannelType, PermissionFlagsBits } = require('discord.js');

const config = require('./src/config');
const tickets = require('./src/handlers/tickets');
const verify = require('./src/handlers/verify');

const ROLES = {
  verified: { name: '✅ ยืนยันแล้ว', color: 0x57f287 },
  unverified: { name: '🔒 ยังไม่ยืนยัน', color: 0x99aab5 },
  staff: { name: '🛠️ ทีมงาน', color: 0x5865f2, hoist: true },
};

const log = (...args) => console.log(...args);

async function findOrCreateRole(guild, key, spec) {
  const existing = guild.roles.cache.find((role) => role.name === spec.name);
  if (existing) {
    log(`   • ยศ "${spec.name}" มีอยู่แล้ว → ใช้ตัวเดิม`);
    return { role: existing, created: false };
  }
  const role = await guild.roles.create({
    name: spec.name,
    colors: { primaryColor: spec.color },
    hoist: spec.hoist ?? false,
    mentionable: false,
    reason: 'ตั้งค่าเริ่มต้นโดย NEO SHOP Bot',
  });
  log(`   ✅ สร้างยศ "${spec.name}"`);
  return { role, created: true };
}

async function findOrCreateChannel(guild, { name, type, parent, overwrites, topic }) {
  const existing = guild.channels.cache.find(
    (channel) => channel.name === name && channel.type === type && (!parent || channel.parentId === parent),
  );
  if (existing) {
    log(`   • ห้อง "${name}" มีอยู่แล้ว → ใช้ตัวเดิม`);
    return { channel: existing, created: false };
  }
  const channel = await guild.channels.create({
    name,
    type,
    parent,
    topic,
    permissionOverwrites: overwrites,
    reason: 'ตั้งค่าเริ่มต้นโดย NEO SHOP Bot',
  });
  log(`   ✅ สร้างห้อง "${name}"`);
  return { channel, created: true };
}

const client = new Client({ intents: [GatewayIntentBits.Guilds] });

client.once('clientReady', async (bot) => {
  try {
    const guild = await bot.guilds.fetch(process.env.DISCORD_GUILD_ID);
    await guild.roles.fetch();
    await guild.channels.fetch();
    const everyone = guild.roles.everyone.id;
    const me = await guild.members.fetchMe();

    log(`\n🏠 เซิร์ฟเวอร์: ${guild.name}\n`);

    /* ------------------------------------------------------------- roles */
    log('👥 ยศ');
    const verified = await findOrCreateRole(guild, 'verified', ROLES.verified);
    const unverified = await findOrCreateRole(guild, 'unverified', ROLES.unverified);
    const staff = await findOrCreateRole(guild, 'staff', ROLES.staff);

    /* ---------------------------------------------------------- channels */
    log('\n📁 หมวดหมู่และห้อง');

    // 1) หมวดยืนยันตัวตน — ทุกคนเห็น แต่พิมพ์ไม่ได้
    const verifyCat = await findOrCreateChannel(guild, {
      name: '🔐 ยืนยันตัวตน',
      type: ChannelType.GuildCategory,
      overwrites: [
        { id: everyone, allow: [PermissionFlagsBits.ViewChannel], deny: [PermissionFlagsBits.SendMessages] },
      ],
    });

    const verifyChannel = await findOrCreateChannel(guild, {
      name: 'ยืนยันตัวตน',
      type: ChannelType.GuildText,
      parent: verifyCat.channel.id,
      topic: 'กดปุ่มด้านล่างเพื่อยืนยันตัวตนและรับยศ',
      overwrites: [
        {
          id: everyone,
          allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.ReadMessageHistory],
          deny: [PermissionFlagsBits.SendMessages, PermissionFlagsBits.AddReactions],
        },
      ],
    });

    // 2) หมวดตั๋ว — ซ่อนจากคนทั่วไป, ห้องตั๋วจะถูกสร้างในนี้
    const ticketCat = await findOrCreateChannel(guild, {
      name: '🎫 ระบบตั๋ว',
      type: ChannelType.GuildCategory,
      overwrites: [
        { id: everyone, deny: [PermissionFlagsBits.ViewChannel] },
        { id: staff.role.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.ReadMessageHistory] },
      ],
    });

    const ticketPanelChannel = await findOrCreateChannel(guild, {
      name: 'เปิดตั๋ว',
      type: ChannelType.GuildText,
      parent: ticketCat.channel.id,
      topic: 'เลือกหัวข้อด้านล่างเพื่อเปิดตั๋วคุยกับทีมงาน',
      overwrites: [
        { id: everyone, deny: [PermissionFlagsBits.ViewChannel] },
        {
          id: verified.role.id,
          allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.ReadMessageHistory],
          deny: [PermissionFlagsBits.SendMessages],
        },
        {
          id: staff.role.id,
          allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.ReadMessageHistory, PermissionFlagsBits.SendMessages],
        },
      ],
    });

    // 3) หมวด log — เฉพาะทีมงาน
    const logCat = await findOrCreateChannel(guild, {
      name: '📋 บันทึกระบบ',
      type: ChannelType.GuildCategory,
      overwrites: [
        { id: everyone, deny: [PermissionFlagsBits.ViewChannel] },
        {
          id: staff.role.id,
          allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.ReadMessageHistory],
          deny: [PermissionFlagsBits.SendMessages],
        },
      ],
    });

    const ticketLog = await findOrCreateChannel(guild, {
      name: 'ticket-logs',
      type: ChannelType.GuildText,
      parent: logCat.channel.id,
      topic: 'บันทึกการเปิด/ปิดตั๋ว พร้อมไฟล์ transcript',
      overwrites: [{ id: everyone, deny: [PermissionFlagsBits.ViewChannel] }],
    });

    const verifyLog = await findOrCreateChannel(guild, {
      name: 'verify-logs',
      type: ChannelType.GuildText,
      parent: logCat.channel.id,
      topic: 'บันทึกการยืนยันตัวตนของสมาชิก',
      overwrites: [{ id: everyone, deny: [PermissionFlagsBits.ViewChannel] }],
    });

    /* ------------------------------------------------------- config.json */
    const configPath = path.join(__dirname, 'config.json');
    const data = JSON.parse(fs.readFileSync(configPath, 'utf8'));

    data.ticket.categoryId = ticketCat.channel.id;
    data.ticket.logChannelId = ticketLog.channel.id;
    data.ticket.staffRoleIds = [staff.role.id];
    data.verify.roleId = verified.role.id;
    data.verify.unverifiedRoleId = unverified.role.id;
    data.verify.logChannelId = verifyLog.channel.id;
    data.verify.autoRoleOnJoin = true;

    fs.writeFileSync(configPath, `${JSON.stringify(data, null, 2)}\n`, 'utf8');
    config.reload();
    log('\n💾 เขียน ID ทั้งหมดลง config.json เรียบร้อย');

    /* ------------------------------------------------------------ panels */
    log('\n📤 แผงควบคุม');
    if (verifyChannel.created) {
      await verifyChannel.channel.send(verify.buildPanel());
      log(`   ✅ ส่งแผงยืนยันตัวตนไปที่ #${verifyChannel.channel.name}`);
    } else {
      log(`   • #${verifyChannel.channel.name} มีอยู่แล้ว — ใช้ /setup-verify ถ้าต้องการส่งแผงใหม่`);
    }

    if (ticketPanelChannel.created) {
      await ticketPanelChannel.channel.send(tickets.buildPanel());
      log(`   ✅ ส่งแผงเปิดตั๋วไปที่ #${ticketPanelChannel.channel.name}`);
    } else {
      log(`   • #${ticketPanelChannel.channel.name} มีอยู่แล้ว — ใช้ /setup-ticket ถ้าต้องการส่งแผงใหม่`);
    }

    /* ------------------------------------------------------------- check */
    log('\n🔍 ตรวจสอบลำดับยศ');
    const botTop = me.roles.highest.position;
    const problems = [verified.role, unverified.role, staff.role].filter((role) => role.position >= botTop);
    if (problems.length) {
      log(`   ⚠️  ยศบอทอยู่ต่ำกว่า: ${problems.map((r) => r.name).join(', ')}`);
      log('       → ไปที่ Server Settings > Roles แล้วลากยศของบอทขึ้นไปไว้บนสุด');
    } else {
      log(`   ✅ ยศบอท (ตำแหน่ง ${botTop}) อยู่เหนือยศทั้งหมดที่ต้องแจก`);
    }

    log('\n🎉 ตั้งค่าเสร็จสมบูรณ์ — รีสตาร์ทบอท (npm start) หรือใช้ /admin reload\n');
  } catch (error) {
    console.error('\n❌ ตั้งค่าไม่สำเร็จ:', error);
    process.exitCode = 1;
  } finally {
    await client.destroy();
  }
});

client.login(process.env.DISCORD_TOKEN);
