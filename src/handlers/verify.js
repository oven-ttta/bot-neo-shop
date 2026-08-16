const {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  MessageFlags,
} = require('discord.js');

const config = require('../config');
const store = require('../utils/store');

/** รหัส captcha ที่ยังรอการกรอก: userId -> { code, expiresAt } */
const pending = new Map();

// ตัดตัวอักษรที่สับสนง่ายออก (0/O, 1/I/L)
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

function ephemeral(interaction, content) {
  const payload = { content, flags: MessageFlags.Ephemeral };
  return interaction.replied || interaction.deferred
    ? interaction.followUp(payload)
    : interaction.reply(payload);
}

function generateCode(length) {
  let code = '';
  for (let i = 0; i < length; i += 1) {
    code += ALPHABET[Math.floor(Math.random() * ALPHABET.length)];
  }
  return code;
}

/** แปลงรหัสเป็นบล็อกตัวหนา อ่านง่าย คัดลอกยาก */
function renderCode(code) {
  return `\`\`\`\n${code.split('').join('  ')}\n\`\`\``;
}

/* -------------------------------------------------------------------- panel */

function buildPanel() {
  const rules = config.verify.rules ?? [];

  const embed = new EmbedBuilder()
    .setColor(config.embedColor)
    .setTitle(`✅ ยืนยันตัวตน | ${config.brandName}`)
    .setDescription(
      [
        'กดปุ่ม **ยืนยันตัวตน** ด้านล่างเพื่อรับยศและเข้าถึงห้องทั้งหมดในเซิร์ฟเวอร์',
        config.verify.captcha ? 'ระบบจะให้กรอกรหัสสุ่มสั้น ๆ เพื่อยืนยันว่าคุณไม่ใช่บอท' : '',
        '',
        rules.length ? '**📜 กฎที่ต้องยอมรับก่อนยืนยัน**' : '',
        ...rules.map((rule, index) => `\`${index + 1}.\` ${rule}`),
      ]
        .filter(Boolean)
        .join('\n'),
    )
    .setFooter({ text: 'การกดยืนยันถือว่าคุณยอมรับกฎทั้งหมดข้างต้น' });

  if (config.brandIcon) embed.setThumbnail(config.brandIcon);

  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('verify:start')
      .setLabel('ยืนยันตัวตน')
      .setEmoji('✅')
      .setStyle(ButtonStyle.Success),
  );

  return { embeds: [embed], components: [row] };
}

/* ------------------------------------------------------------------ actions */

async function start(interaction) {
  const { member, user, guild } = interaction;
  const roleId = config.verify.roleId;

  if (!roleId) return ephemeral(interaction, '❌ ยังไม่ได้ตั้งค่า `verify.roleId` ใน config.json — แจ้งแอดมินด้วยครับ');

  const role = guild.roles.cache.get(roleId);
  if (!role) return ephemeral(interaction, '❌ ไม่พบยศที่ตั้งค่าไว้ — แจ้งแอดมินด้วยครับ');

  if (member.roles.cache.has(roleId)) {
    return ephemeral(interaction, '✅ คุณยืนยันตัวตนเรียบร้อยแล้ว ไม่ต้องทำซ้ำ');
  }

  // กันบัญชีที่เพิ่งสร้างใหม่ (บัญชีปลอม / บอทสแปม)
  const minDays = config.verify.minAccountAgeDays ?? 0;
  if (minDays > 0) {
    const ageDays = (Date.now() - user.createdTimestamp) / 86_400_000;
    if (ageDays < minDays) {
      return ephemeral(
        interaction,
        `❌ บัญชีของคุณอายุ ${Math.floor(ageDays)} วัน ซึ่งน้อยกว่าที่กำหนด (${minDays} วัน)\nกรุณาติดต่อทีมงานเพื่อยืนยันด้วยตนเอง`,
      );
    }
  }

  if (!config.verify.captcha) return grantRole(interaction, 'ไม่มี captcha');

  const code = generateCode(config.verify.captchaLength ?? 5);
  const timeout = (config.verify.captchaTimeoutSeconds ?? 180) * 1000;
  pending.set(user.id, { code, expiresAt: Date.now() + timeout });

  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('verify:code')
      .setLabel('กรอกรหัส')
      .setEmoji('⌨️')
      .setStyle(ButtonStyle.Primary),
  );

  return interaction.reply({
    content: [
      '🔐 **รหัสยืนยันของคุณ**',
      renderCode(code),
      `กดปุ่ม **กรอกรหัส** แล้วพิมพ์รหัสข้างบนให้ถูกต้อง (หมดอายุใน ${Math.round(timeout / 1000)} วินาที)`,
    ].join('\n'),
    components: [row],
    flags: MessageFlags.Ephemeral,
  });
}

async function showCodeModal(interaction) {
  const entry = pending.get(interaction.user.id);
  if (!entry || entry.expiresAt < Date.now()) {
    pending.delete(interaction.user.id);
    return ephemeral(interaction, '⌛ รหัสหมดอายุแล้ว กรุณากดปุ่ม **ยืนยันตัวตน** ใหม่อีกครั้ง');
  }

  const modal = new ModalBuilder().setCustomId('verify:modal').setTitle('ยืนยันตัวตน');

  const input = new TextInputBuilder()
    .setCustomId('code')
    .setLabel('พิมพ์รหัสที่เห็นบนหน้าจอ')
    .setPlaceholder('ตัวพิมพ์เล็ก-ใหญ่ไม่มีผล')
    .setStyle(TextInputStyle.Short)
    .setMinLength(entry.code.length)
    .setMaxLength(entry.code.length)
    .setRequired(true);

  modal.addComponents(new ActionRowBuilder().addComponents(input));
  return interaction.showModal(modal);
}

async function checkCode(interaction) {
  const entry = pending.get(interaction.user.id);
  if (!entry || entry.expiresAt < Date.now()) {
    pending.delete(interaction.user.id);
    return ephemeral(interaction, '⌛ รหัสหมดอายุแล้ว กรุณากดปุ่ม **ยืนยันตัวตน** ใหม่อีกครั้ง');
  }

  const answer = interaction.fields.getTextInputValue('code').trim().toUpperCase();
  if (answer !== entry.code) {
    return ephemeral(interaction, '❌ รหัสไม่ถูกต้อง กรุณากดปุ่ม **ยืนยันตัวตน** เพื่อรับรหัสใหม่');
  }

  pending.delete(interaction.user.id);
  return grantRole(interaction, 'ผ่าน captcha');
}

async function grantRole(interaction, method) {
  const { member, guild } = interaction;

  try {
    await member.roles.add(config.verify.roleId, `ยืนยันตัวตนสำเร็จ (${method})`);

    const unverified = config.verify.unverifiedRoleId;
    if (unverified && member.roles.cache.has(unverified)) {
      await member.roles.remove(unverified, 'ยืนยันตัวตนสำเร็จ').catch(() => null);
    }
  } catch (error) {
    console.error('[verify] ให้ยศไม่สำเร็จ:', error);
    return ephemeral(
      interaction,
      '❌ ให้ยศไม่สำเร็จ — ตรวจสอบว่าบอทมีสิทธิ์ `Manage Roles` และยศของบอทอยู่เหนือยศที่จะให้',
    );
  }

  store.markVerified(member.id);

  const logChannelId = config.verify.logChannelId;
  if (logChannelId) {
    const channel = guild.channels.cache.get(logChannelId) ?? (await guild.channels.fetch(logChannelId).catch(() => null));
    if (channel) {
      const embed = new EmbedBuilder()
        .setColor(0x57f287)
        .setTitle('✅ ยืนยันตัวตนสำเร็จ')
        .setThumbnail(member.user.displayAvatarURL())
        .addFields(
          { name: 'สมาชิก', value: `<@${member.id}>`, inline: true },
          { name: 'ID', value: member.id, inline: true },
          { name: 'วิธี', value: method, inline: true },
          { name: 'สร้างบัญชีเมื่อ', value: `<t:${Math.floor(member.user.createdTimestamp / 1000)}:R>` },
        )
        .setTimestamp();
      await channel.send({ embeds: [embed] }).catch(() => null);
    }
  }

  return ephemeral(
    interaction,
    `🎉 ยืนยันตัวตนสำเร็จ! คุณได้รับยศ <@&${config.verify.roleId}> แล้ว ยินดีต้อนรับสู่ **${guild.name}**`,
  );
}

/** ให้ยศ "ยังไม่ยืนยัน" ตอนคนเข้าเซิร์ฟเวอร์ */
async function onGuildMemberAdd(member) {
  if (!config.verify.autoRoleOnJoin) return;
  const roleId = config.verify.unverifiedRoleId;
  if (!roleId || member.user.bot) return;
  await member.roles.add(roleId, 'สมาชิกใหม่ ยังไม่ยืนยันตัวตน').catch(() => null);
}

/* ------------------------------------------------------------------- router */

async function handleButton(interaction) {
  const [, action] = interaction.customId.split(':');
  if (action === 'start') return start(interaction);
  if (action === 'code') return showCodeModal(interaction);
  return ephemeral(interaction, '❌ ปุ่มนี้ใช้งานไม่ได้แล้ว');
}

async function handleModal(interaction) {
  return checkCode(interaction);
}

// ล้างรหัสที่หมดอายุทุก 5 นาที
setInterval(() => {
  const now = Date.now();
  for (const [userId, entry] of pending) {
    if (entry.expiresAt < now) pending.delete(userId);
  }
}, 300_000).unref();

module.exports = { buildPanel, handleButton, handleModal, onGuildMemberAdd };
