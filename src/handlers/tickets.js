const {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ChannelType,
  EmbedBuilder,
  ModalBuilder,
  StringSelectMenuBuilder,
  StringSelectMenuOptionBuilder,
  TextInputBuilder,
  TextInputStyle,
  PermissionFlagsBits,
  MessageFlags,
} = require('discord.js');
const { setTimeout: sleep } = require('node:timers/promises');

const config = require('../config');
const store = require('../utils/store');
const { buildTranscript } = require('../utils/transcript');

const BUTTON_STYLES = {
  Primary: ButtonStyle.Primary,
  Secondary: ButtonStyle.Secondary,
  Success: ButtonStyle.Success,
  Danger: ButtonStyle.Danger,
};

/* ------------------------------------------------------------------ helpers */

function ephemeral(interaction, content) {
  const payload = { content, flags: MessageFlags.Ephemeral };
  return interaction.replied || interaction.deferred
    ? interaction.followUp(payload)
    : interaction.reply(payload);
}

function isStaff(member) {
  const staffRoles = config.ticket.staffRoleIds ?? [];
  if (member.permissions.has(PermissionFlagsBits.ManageGuild)) return true;
  return staffRoles.some((roleId) => member.roles.cache.has(roleId));
}

function staffMentions(guild) {
  return (config.ticket.staffRoleIds ?? [])
    .filter((roleId) => guild.roles.cache.has(roleId))
    .map((roleId) => `<@&${roleId}>`)
    .join(' ');
}

function findCategory(key) {
  return config.ticket.categories.find((category) => category.key === key) ?? null;
}

/** แก้ค่า field เดิมใน embed (ถ้ายังไม่มีจะเพิ่มใหม่) แล้วคืน EmbedBuilder */
function setEmbedField(sourceEmbed, name, value) {
  const embed = EmbedBuilder.from(sourceEmbed);
  const fields = [...(embed.data.fields ?? [])];
  const index = fields.findIndex((field) => field.name === name);
  const field = { name, value, inline: true };

  if (index >= 0) fields[index] = field;
  else fields.push(field);

  return embed.setFields(fields);
}

/** คืนค่าระดับความสำคัญ ถ้าหาไม่เจอจะใช้ค่าเริ่มต้นจาก config */
function findPriority(key) {
  const priorities = config.ticket.priorities ?? [];
  return (
    priorities.find((priority) => priority.key === key) ??
    priorities.find((priority) => priority.key === config.ticket.defaultPriority) ??
    priorities[0] ??
    null
  );
}

/* -------------------------------------------------------------------- panel */

/** ข้อความ panel สำหรับให้สมาชิกกดเปิดตั๋ว */
function buildPanel() {
  const categories = config.ticket.categories;

  const embed = new EmbedBuilder()
    .setColor(config.embedColor)
    .setTitle(`🎫 ระบบเปิดตั๋ว | ${config.brandName}`)
    .setDescription(
      [
        'กดปุ่มด้านล่างตามหัวข้อที่ต้องการ ระบบจะสร้างห้องส่วนตัวให้คุณกับทีมงาน',
        '',
        ...categories.map((category) => `${category.emoji} **${category.label}** — ${category.description}`),
        '',
        '> ⚠️ เปิดตั๋วเพื่อก่อกวนหรือไม่มีเหตุผล อาจถูกดำเนินการตามกฎเซิร์ฟเวอร์',
      ].join('\n'),
    )
    .setFooter({ text: `${config.brandName} • เวลาทำการ 10:00 - 24:00 น.` });

  if (config.brandIcon) embed.setThumbnail(config.brandIcon);

  const rows = [];
  for (let i = 0; i < categories.length; i += 5) {
    const row = new ActionRowBuilder().addComponents(
      categories.slice(i, i + 5).map((category) =>
        new ButtonBuilder()
          .setCustomId(`ticket:open:${category.key}`)
          .setLabel(category.label)
          .setEmoji(category.emoji)
          .setStyle(BUTTON_STYLES[category.style] ?? ButtonStyle.Secondary),
      ),
    );
    rows.push(row);
  }

  return { embeds: [embed], components: rows };
}

/* ------------------------------------------------------------------ opening */

/** กดปุ่มเลือกหัวข้อ -> เปิดฟอร์มให้กรอกรายละเอียดก่อน */
async function promptOpen(interaction, categoryKey) {
  const category = findCategory(categoryKey);
  if (!category) return ephemeral(interaction, '❌ ไม่พบหัวข้อนี้ในระบบ กรุณาแจ้งทีมงาน');

  const open = store.openTicketsOf(interaction.guild, interaction.user.id);
  const max = config.ticket.maxOpenPerUser ?? 1;
  if (open.length >= max) {
    return ephemeral(
      interaction,
      `❌ คุณมีตั๋วที่ยังเปิดอยู่ ${open.length}/${max} ห้อง\nกรุณาใช้ห้องเดิม: ${open.map((t) => `<#${t.channelId}>`).join(', ')}`,
    );
  }

  const modal = new ModalBuilder()
    .setCustomId(`ticket:modal:${category.key}`)
    .setTitle(`เปิดตั๋ว: ${category.label}`.slice(0, 45));

  const subject = new TextInputBuilder()
    .setCustomId('subject')
    .setLabel('หัวข้อ / สินค้าที่สนใจ')
    .setPlaceholder('เช่น ต้องการซื้อ Nitro 1 เดือน')
    .setStyle(TextInputStyle.Short)
    .setMaxLength(100)
    .setRequired(true);

  const detail = new TextInputBuilder()
    .setCustomId('detail')
    .setLabel('รายละเอียด')
    .setPlaceholder('อธิบายสิ่งที่ต้องการ / ปัญหาที่พบ ให้ละเอียดที่สุด')
    .setStyle(TextInputStyle.Paragraph)
    .setMaxLength(900)
    .setRequired(true);

  const contact = new TextInputBuilder()
    .setCustomId('contact')
    .setLabel('ช่องทางติดต่อสำรอง (ไม่บังคับ)')
    .setPlaceholder('Line / เบอร์โทร / อีเมล')
    .setStyle(TextInputStyle.Short)
    .setMaxLength(100)
    .setRequired(false);

  modal.addComponents(
    new ActionRowBuilder().addComponents(subject),
    new ActionRowBuilder().addComponents(detail),
    new ActionRowBuilder().addComponents(contact),
  );

  return interaction.showModal(modal);
}

/** สร้างห้องตั๋วหลังกรอกฟอร์มเสร็จ */
async function createTicket(interaction, categoryKey) {
  const category = findCategory(categoryKey);
  if (!category) return ephemeral(interaction, '❌ ไม่พบหัวข้อนี้ในระบบ');

  await interaction.deferReply({ flags: MessageFlags.Ephemeral });

  const { guild, user } = interaction;
  const subject = interaction.fields.getTextInputValue('subject');
  const detail = interaction.fields.getTextInputValue('detail');
  const contact = interaction.fields.getTextInputValue('contact') || '-';

  const number = store.nextTicketNumber();
  const name = `${category.slug ?? 'ticket'}-${String(number).padStart(4, '0')}`;

  const overwrites = [
    { id: guild.roles.everyone.id, deny: [PermissionFlagsBits.ViewChannel] },
    {
      id: user.id,
      allow: [
        PermissionFlagsBits.ViewChannel,
        PermissionFlagsBits.SendMessages,
        PermissionFlagsBits.ReadMessageHistory,
        PermissionFlagsBits.AttachFiles,
        PermissionFlagsBits.EmbedLinks,
      ],
    },
    {
      id: guild.members.me.id,
      allow: [
        PermissionFlagsBits.ViewChannel,
        PermissionFlagsBits.SendMessages,
        PermissionFlagsBits.ReadMessageHistory,
        PermissionFlagsBits.ManageChannels,
        PermissionFlagsBits.ManageMessages,
      ],
    },
  ];

  for (const roleId of config.ticket.staffRoleIds ?? []) {
    if (!guild.roles.cache.has(roleId)) continue;
    overwrites.push({
      id: roleId,
      allow: [
        PermissionFlagsBits.ViewChannel,
        PermissionFlagsBits.SendMessages,
        PermissionFlagsBits.ReadMessageHistory,
        PermissionFlagsBits.AttachFiles,
        PermissionFlagsBits.EmbedLinks,
        PermissionFlagsBits.ManageMessages,
      ],
    });
  }

  let channel;
  try {
    channel = await guild.channels.create({
      name,
      type: ChannelType.GuildText,
      parent: config.ticket.categoryId || undefined,
      topic: `เจ้าของตั๋ว: ${user.tag} (${user.id}) • หัวข้อ: ${category.label}`,
      permissionOverwrites: overwrites,
      reason: `เปิดตั๋วโดย ${user.tag}`,
    });
  } catch (error) {
    console.error('[ticket] สร้างห้องไม่สำเร็จ:', error);
    return interaction.editReply(
      '❌ สร้างห้องตั๋วไม่สำเร็จ — ตรวจสอบว่าบอทมีสิทธิ์ `Manage Channels` และ `categoryId` ใน config.json ถูกต้อง',
    );
  }

  const priority = findPriority(config.ticket.defaultPriority);

  store.addTicket(channel.id, {
    number,
    ownerId: user.id,
    categoryKey: category.key,
    subject,
    claimedBy: null,
    priority: priority?.key ?? null,
  });

  const embed = new EmbedBuilder()
    .setColor(priority?.color ?? config.embedColor)
    .setAuthor({ name: user.tag, iconURL: user.displayAvatarURL() })
    .setTitle(`${category.emoji} ตั๋ว #${String(number).padStart(4, '0')} — ${category.label}`)
    .addFields(
      { name: 'หัวข้อ', value: subject },
      { name: 'รายละเอียด', value: detail },
      { name: 'ช่องทางติดต่อสำรอง', value: contact, inline: true },
      { name: 'ผู้เปิดตั๋ว', value: `<@${user.id}>`, inline: true },
      { name: 'สถานะ', value: '🟡 รอทีมงานรับเรื่อง', inline: true },
      { name: 'ความสำคัญ', value: priority ? `${priority.emoji} ${priority.label}` : '-', inline: true },
    )
    .setFooter({ text: 'ทีมงานจะตอบกลับโดยเร็วที่สุด กรุณารอสักครู่' })
    .setTimestamp();

  const message = await channel.send({
    content: `<@${user.id}> ${staffMentions(guild)}`.trim(),
    embeds: [embed],
    components: buildTicketComponents({ priority: priority?.key }),
  });

  await message.pin().catch(() => null);

  await logTicket(guild, {
    color: 0x57f287,
    title: '📥 เปิดตั๋วใหม่',
    fields: [
      { name: 'ห้อง', value: `${channel} (\`${channel.name}\`)`, inline: true },
      { name: 'ผู้เปิด', value: `<@${user.id}>`, inline: true },
      { name: 'หัวข้อ', value: `${category.label} — ${subject}` },
    ],
  });

  return interaction.editReply(`✅ สร้างตั๋วเรียบร้อย: ${channel}`);
}

/** แถวปุ่มควบคุม + แถวเลือกระดับความสำคัญ ของข้อความหลักในห้องตั๋ว */
function buildTicketComponents({ claimed = false, priority, disabled = false } = {}) {
  const current = findPriority(priority);

  const buttons = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('ticket:claim')
      .setLabel(claimed ? 'รับเรื่องแล้ว' : 'รับเรื่อง')
      .setEmoji('🙋')
      .setStyle(ButtonStyle.Success)
      .setDisabled(claimed || disabled),
    new ButtonBuilder()
      .setCustomId('ticket:transcript')
      .setLabel('บันทึกสนทนา')
      .setEmoji('📄')
      .setStyle(ButtonStyle.Secondary)
      .setDisabled(disabled),
    new ButtonBuilder()
      .setCustomId('ticket:close')
      .setLabel('ปิดตั๋ว')
      .setEmoji('🔒')
      .setStyle(ButtonStyle.Danger)
      .setDisabled(disabled),
  );

  const priorities = config.ticket.priorities ?? [];
  if (priorities.length === 0) return [buttons];

  const select = new ActionRowBuilder().addComponents(
    new StringSelectMenuBuilder()
      .setCustomId('ticket:priority')
      .setPlaceholder(current ? `ความสำคัญ: ${current.emoji} ${current.label}` : 'เลือกระดับความสำคัญ')
      .setDisabled(disabled)
      .addOptions(
        priorities.map((item) =>
          new StringSelectMenuOptionBuilder()
            .setValue(item.key)
            .setLabel(item.label)
            .setDescription(item.description ?? ' ')
            .setEmoji(item.emoji)
            .setDefault(item.key === current?.key),
        ),
      ),
  );

  return [buttons, select];
}

/* ---------------------------------------------------------------- in-ticket */

async function claim(interaction) {
  const ticket = store.getTicket(interaction.channelId);
  if (!ticket) return ephemeral(interaction, '❌ ห้องนี้ไม่ใช่ห้องตั๋ว');
  if (!isStaff(interaction.member)) return ephemeral(interaction, '❌ เฉพาะทีมงานเท่านั้นที่รับเรื่องได้');
  if (ticket.claimedBy) return ephemeral(interaction, `❌ ตั๋วนี้ถูกรับไปแล้วโดย <@${ticket.claimedBy}>`);

  store.updateTicket(interaction.channelId, { claimedBy: interaction.user.id });

  const embed = setEmbedField(interaction.message.embeds[0], 'สถานะ', `🟢 รับเรื่องโดย <@${interaction.user.id}>`);

  await interaction.update({
    embeds: [embed],
    components: buildTicketComponents({ claimed: true, priority: ticket.priority }),
  });
  return interaction.followUp({ content: `🙋 <@${interaction.user.id}> เข้ามาดูแลตั๋วนี้แล้ว` });
}

/** เปลี่ยนระดับความสำคัญของตั๋วจาก select menu */
async function setPriority(interaction) {
  const ticket = store.getTicket(interaction.channelId);
  if (!ticket) return ephemeral(interaction, '❌ ห้องนี้ไม่ใช่ห้องตั๋ว');

  const staffOnly = config.ticket.priorityStaffOnly ?? true;
  const allowed = isStaff(interaction.member) || (!staffOnly && interaction.user.id === ticket.ownerId);
  if (!allowed) return ephemeral(interaction, '❌ เฉพาะทีมงานเท่านั้นที่ปรับระดับความสำคัญได้');

  const chosen = findPriority(interaction.values[0]);
  if (!chosen) return ephemeral(interaction, '❌ ไม่พบระดับความสำคัญนี้');

  if (chosen.key === ticket.priority) {
    return ephemeral(interaction, `ℹ️ ตั๋วนี้อยู่ที่ระดับ ${chosen.emoji} **${chosen.label}** อยู่แล้ว`);
  }

  const previous = findPriority(ticket.priority);
  store.updateTicket(interaction.channelId, { priority: chosen.key });

  const embed = setEmbedField(interaction.message.embeds[0], 'ความสำคัญ', `${chosen.emoji} ${chosen.label}`);
  embed.setColor(chosen.color ?? config.embedColor);

  await interaction.update({
    embeds: [embed],
    components: buildTicketComponents({ claimed: Boolean(ticket.claimedBy), priority: chosen.key }),
  });

  const from = previous ? `${previous.emoji} ${previous.label}` : '-';
  await interaction.channel.send({
    content: chosen.ping ? staffMentions(interaction.guild) : undefined,
    embeds: [
      new EmbedBuilder()
        .setColor(chosen.color ?? config.embedColor)
        .setDescription(
          `${chosen.emoji} <@${interaction.user.id}> ปรับระดับความสำคัญ **${from} → ${chosen.emoji} ${chosen.label}**`,
        ),
    ],
  });

  return logTicket(interaction.guild, {
    color: parseInt((chosen.color ?? '#5865F2').replace('#', ''), 16),
    title: '🔔 เปลี่ยนระดับความสำคัญ',
    fields: [
      { name: 'เลขตั๋ว', value: `#${String(ticket.number).padStart(4, '0')}`, inline: true },
      { name: 'ห้อง', value: `${interaction.channel}`, inline: true },
      { name: 'เปลี่ยนโดย', value: `<@${interaction.user.id}>`, inline: true },
      { name: 'ระดับ', value: `${from} → ${chosen.emoji} ${chosen.label}` },
    ],
  });
}

async function askClose(interaction) {
  const ticket = store.getTicket(interaction.channelId);
  if (!ticket) return ephemeral(interaction, '❌ ห้องนี้ไม่ใช่ห้องตั๋ว');
  if (!isStaff(interaction.member) && interaction.user.id !== ticket.ownerId) {
    return ephemeral(interaction, '❌ คุณไม่มีสิทธิ์ปิดตั๋วนี้');
  }

  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('ticket:close:confirm')
      .setLabel('ยืนยันปิดตั๋ว')
      .setEmoji('✅')
      .setStyle(ButtonStyle.Danger),
    new ButtonBuilder()
      .setCustomId('ticket:close:cancel')
      .setLabel('ยกเลิก')
      .setStyle(ButtonStyle.Secondary),
  );

  return interaction.reply({
    content: '⚠️ ยืนยันการปิดตั๋ว? ระบบจะบันทึกบทสนทนาแล้วลบห้องนี้',
    components: [row],
    flags: MessageFlags.Ephemeral,
  });
}

/**
 * ตรรกะปิดตั๋วส่วนกลาง: แจ้งในห้อง → ทำ transcript → ส่ง log → DM เจ้าของ → ลบห้อง
 * ใช้ร่วมกันทั้งปุ่ม/คำสั่งในดิสคอร์ด และหน้าเว็บ dashboard
 * @param {object} opts
 * @param {import('discord.js').TextChannel} opts.channel ห้องตั๋ว
 * @param {string} opts.closerMention ข้อความสำหรับแสดงในห้อง (เช่น <@id> หรือ "แดชบอร์ด")
 * @param {string} opts.closerLabel ชื่อผู้ปิด สำหรับ log/transcript
 */
async function performClose({ channel, closerMention, closerLabel }) {
  const ticket = store.getTicket(channel.id);
  if (!ticket) return { ok: false, reason: 'not-ticket' };

  const delay = config.ticket.closeDelaySeconds ?? 5;
  const guild = channel.guild;
  const category = findCategory(ticket.categoryKey);
  const priority = findPriority(ticket.priority);
  const owner = await guild.client.users.fetch(ticket.ownerId).catch(() => null);
  const num = `#${String(ticket.number).padStart(4, '0')}`;

  await channel
    .send({
      embeds: [
        new EmbedBuilder()
          .setColor(0xed4245)
          .setDescription(`🔒 ตั๋วถูกปิดโดย ${closerMention} — ห้องนี้จะถูกลบใน ${delay} วินาที`),
      ],
    })
    .catch(() => null);

  let transcript = null;
  try {
    transcript = await buildTranscript(channel, {
      'เลขตั๋ว': num,
      'หัวข้อ': `${category?.label ?? ticket.categoryKey} — ${ticket.subject ?? '-'}`,
      'เจ้าของตั๋ว': owner ? `${owner.tag} (${owner.id})` : ticket.ownerId,
      'ผู้รับเรื่อง': ticket.claimedBy ? `<@${ticket.claimedBy}>` : 'ไม่มี',
      'ความสำคัญ': priority ? `${priority.emoji} ${priority.label}` : '-',
      'ปิดโดย': closerLabel,
    });
  } catch (error) {
    console.error('[ticket] สร้าง transcript ไม่สำเร็จ:', error);
  }

  await logTicket(guild, {
    color: 0xed4245,
    title: '📤 ปิดตั๋ว',
    fields: [
      { name: 'เลขตั๋ว', value: num, inline: true },
      { name: 'เจ้าของตั๋ว', value: `<@${ticket.ownerId}>`, inline: true },
      { name: 'ปิดโดย', value: closerLabel, inline: true },
      { name: 'หัวข้อ', value: `${category?.label ?? ticket.categoryKey} — ${ticket.subject ?? '-'}` },
      { name: 'ความสำคัญ', value: priority ? `${priority.emoji} ${priority.label}` : '-', inline: true },
      { name: 'จำนวนข้อความ', value: String(transcript?.messageCount ?? 0), inline: true },
    ],
    files: transcript ? [transcript.attachment] : [],
  });

  if (config.ticket.dmTranscriptToOwner && owner && transcript) {
    // ต้องสร้างไฟล์ใหม่ เพราะ attachment เดิมถูกใช้ส่งไปแล้ว
    const dmCopy = await buildTranscript(channel).catch(() => null);
    await owner
      .send({
        content: `📄 บทสนทนาตั๋ว ${num} ของคุณที่ **${guild.name}**`,
        files: dmCopy ? [dmCopy.attachment] : [],
      })
      .catch(() => null);
  }

  store.removeTicket(channel.id);
  await sleep(delay * 1000);
  await channel.delete(`ปิดตั๋วโดย ${closerLabel}`).catch(() => null);
  return { ok: true, number: ticket.number };
}

async function closeTicket(interaction) {
  const channel = interaction.channel;
  const ticket = store.getTicket(channel.id);
  if (!ticket) return ephemeral(interaction, '❌ ห้องนี้ไม่ใช่ห้องตั๋ว');
  if (!isStaff(interaction.member) && interaction.user.id !== ticket.ownerId) {
    return ephemeral(interaction, '❌ คุณไม่มีสิทธิ์ปิดตั๋วนี้');
  }

  if (interaction.isButton()) {
    await interaction.update({ content: '⏳ กำลังบันทึกบทสนทนาและปิดตั๋ว...', components: [] });
  } else {
    await interaction.reply({ content: '⏳ กำลังบันทึกบทสนทนาและปิดตั๋ว...', flags: MessageFlags.Ephemeral });
  }

  await performClose({
    channel,
    closerMention: `<@${interaction.user.id}>`,
    closerLabel: interaction.user.tag,
  });
}

/** ปิดตั๋วจากหน้าเว็บ dashboard */
async function closeTicketByChannel(client, channelId, closerLabel = 'แดชบอร์ด') {
  const channel = await client.channels.fetch(channelId).catch(() => null);
  if (!channel) {
    store.removeTicket(channelId);
    return { ok: false, reason: 'no-channel' };
  }
  return performClose({ channel, closerMention: `🖥️ ${closerLabel}`, closerLabel });
}

async function sendTranscript(interaction) {
  const ticket = store.getTicket(interaction.channelId);
  if (!ticket) return ephemeral(interaction, '❌ ห้องนี้ไม่ใช่ห้องตั๋ว');
  if (!isStaff(interaction.member) && interaction.user.id !== ticket.ownerId) {
    return ephemeral(interaction, '❌ คุณไม่มีสิทธิ์ดึงบทสนทนาของห้องนี้');
  }

  await interaction.deferReply({ flags: MessageFlags.Ephemeral });
  const { attachment, messageCount } = await buildTranscript(interaction.channel, {
    'เลขตั๋ว': `#${String(ticket.number).padStart(4, '0')}`,
    'เจ้าของตั๋ว': `<@${ticket.ownerId}>`,
  });

  return interaction.editReply({
    content: `📄 บันทึกบทสนทนา ${messageCount} ข้อความ`,
    files: [attachment],
  });
}

/* ------------------------------------------------------------------ members */

async function addMember(interaction, user) {
  const ticket = store.getTicket(interaction.channelId);
  if (!ticket) return ephemeral(interaction, '❌ ห้องนี้ไม่ใช่ห้องตั๋ว');
  if (!isStaff(interaction.member)) return ephemeral(interaction, '❌ เฉพาะทีมงานเท่านั้น');

  await interaction.channel.permissionOverwrites.edit(user.id, {
    ViewChannel: true,
    SendMessages: true,
    ReadMessageHistory: true,
    AttachFiles: true,
  });

  return interaction.reply({ content: `✅ เพิ่ม <@${user.id}> เข้าห้องตั๋วแล้ว` });
}

async function removeMember(interaction, user) {
  const ticket = store.getTicket(interaction.channelId);
  if (!ticket) return ephemeral(interaction, '❌ ห้องนี้ไม่ใช่ห้องตั๋ว');
  if (!isStaff(interaction.member)) return ephemeral(interaction, '❌ เฉพาะทีมงานเท่านั้น');
  if (user.id === ticket.ownerId) return ephemeral(interaction, '❌ ลบเจ้าของตั๋วออกจากห้องไม่ได้');

  await interaction.channel.permissionOverwrites.delete(user.id);
  return interaction.reply({ content: `✅ นำ <@${user.id}> ออกจากห้องตั๋วแล้ว` });
}

async function renameTicket(interaction, name) {
  const ticket = store.getTicket(interaction.channelId);
  if (!ticket) return ephemeral(interaction, '❌ ห้องนี้ไม่ใช่ห้องตั๋ว');
  if (!isStaff(interaction.member)) return ephemeral(interaction, '❌ เฉพาะทีมงานเท่านั้น');

  await interaction.deferReply();
  await interaction.channel.setName(name.slice(0, 90));
  return interaction.editReply(`✅ เปลี่ยนชื่อห้องเป็น \`${interaction.channel.name}\``);
}

/* ---------------------------------------------------------------- utilities */

async function logTicket(guild, { color, title, fields, files = [] }) {
  const channelId = config.ticket.logChannelId;
  if (!channelId) return;

  const channel = guild.channels.cache.get(channelId) ?? (await guild.channels.fetch(channelId).catch(() => null));
  if (!channel) return;

  const embed = new EmbedBuilder().setColor(color).setTitle(title).addFields(fields).setTimestamp();
  await channel.send({ embeds: [embed], files }).catch((error) => console.error('[ticket] ส่ง log ไม่สำเร็จ:', error));
}

/* ------------------------------------------------------------------- router */

async function handleButton(interaction) {
  const [, action, arg] = interaction.customId.split(':');

  switch (action) {
    case 'open':
      return promptOpen(interaction, arg);
    case 'claim':
      return claim(interaction);
    case 'transcript':
      return sendTranscript(interaction);
    case 'close':
      if (arg === 'confirm') return closeTicket(interaction);
      if (arg === 'cancel') return interaction.update({ content: '❎ ยกเลิกการปิดตั๋วแล้ว', components: [] });
      return askClose(interaction);
    default:
      return ephemeral(interaction, '❌ ปุ่มนี้ใช้งานไม่ได้แล้ว');
  }
}

async function handleModal(interaction) {
  const [, kind, arg] = interaction.customId.split(':');
  if (kind === 'modal') return createTicket(interaction, arg);
  return ephemeral(interaction, '❌ ฟอร์มนี้ใช้งานไม่ได้แล้ว');
}

async function handleSelect(interaction) {
  const [, action] = interaction.customId.split(':');
  if (action === 'priority') return setPriority(interaction);
  return ephemeral(interaction, '❌ เมนูนี้ใช้งานไม่ได้แล้ว');
}

module.exports = {
  buildPanel,
  buildTicketComponents,
  handleButton,
  handleModal,
  handleSelect,
  closeTicket,
  closeTicketByChannel,
  addMember,
  removeMember,
  renameTicket,
  isStaff,
  findCategory,
  findPriority,
};
