const { SlashCommandBuilder, PermissionFlagsBits, MessageFlags, EmbedBuilder } = require('discord.js');
const config = require('../config');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('admin')
    .setDescription('คำสั่งสำหรับแอดมิน')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .setDMPermission(false)
    .addSubcommand((sub) =>
      sub
        .setName('verify-user')
        .setDescription('ยืนยันตัวตนให้สมาชิกด้วยตนเอง')
        .addUserOption((option) => option.setName('สมาชิก').setDescription('คนที่จะยืนยันให้').setRequired(true)),
    )
    .addSubcommand((sub) => sub.setName('reload').setDescription('โหลด config.json ใหม่โดยไม่ต้องรีสตาร์ทบอท'))
    .addSubcommand((sub) => sub.setName('check').setDescription('ตรวจสอบการตั้งค่าทั้งหมดว่าครบหรือยัง')),

  async execute(interaction) {
    const sub = interaction.options.getSubcommand();

    if (sub === 'reload') {
      config.reload();
      return interaction.reply({ content: '✅ โหลด config.json ใหม่เรียบร้อย', flags: MessageFlags.Ephemeral });
    }

    if (sub === 'verify-user') {
      const user = interaction.options.getUser('สมาชิก');
      const member = await interaction.guild.members.fetch(user.id).catch(() => null);
      if (!member) return interaction.reply({ content: '❌ ไม่พบสมาชิกคนนี้', flags: MessageFlags.Ephemeral });
      if (!config.verify.roleId) {
        return interaction.reply({ content: '❌ ยังไม่ได้ตั้งค่า `verify.roleId`', flags: MessageFlags.Ephemeral });
      }

      try {
        await member.roles.add(config.verify.roleId, `ยืนยันด้วยตนเองโดย ${interaction.user.tag}`);
        if (config.verify.unverifiedRoleId && member.roles.cache.has(config.verify.unverifiedRoleId)) {
          await member.roles.remove(config.verify.unverifiedRoleId).catch(() => null);
        }
      } catch {
        return interaction.reply({
          content: '❌ ให้ยศไม่สำเร็จ — ตรวจสอบสิทธิ์ `Manage Roles` และลำดับยศของบอท',
          flags: MessageFlags.Ephemeral,
        });
      }

      return interaction.reply({ content: `✅ ยืนยันตัวตนให้ <@${user.id}> เรียบร้อย` });
    }

    // check
    const guild = interaction.guild;
    const check = (label, value, kind) => {
      if (!value) return `⚪ ${label}: *ยังไม่ได้ตั้งค่า*`;
      const exists = kind === 'role' ? guild.roles.cache.has(value) : guild.channels.cache.has(value);
      return exists
        ? `✅ ${label}: ${kind === 'role' ? `<@&${value}>` : `<#${value}>`}`
        : `❌ ${label}: \`${value}\` — ไม่พบในเซิร์ฟเวอร์นี้`;
    };

    const staffRoles = config.ticket.staffRoleIds ?? [];
    const embed = new EmbedBuilder()
      .setColor(config.embedColor)
      .setTitle('🔍 ตรวจสอบการตั้งค่า')
      .addFields(
        {
          name: '🎫 ระบบตั๋ว',
          value: [
            check('หมวดหมู่ห้องตั๋ว', config.ticket.categoryId, 'channel'),
            check('ห้อง log ตั๋ว', config.ticket.logChannelId, 'channel'),
            staffRoles.length
              ? staffRoles.map((id) => check('ยศทีมงาน', id, 'role')).join('\n')
              : '⚪ ยศทีมงาน: *ยังไม่ได้ตั้งค่า*',
            `• เปิดตั๋วได้สูงสุด ${config.ticket.maxOpenPerUser} ห้อง/คน`,
          ].join('\n'),
        },
        {
          name: '✅ ระบบยืนยันตัวตน',
          value: [
            check('ยศผู้ยืนยันแล้ว', config.verify.roleId, 'role'),
            check('ยศยังไม่ยืนยัน', config.verify.unverifiedRoleId, 'role'),
            check('ห้อง log ยืนยัน', config.verify.logChannelId, 'channel'),
            `• Captcha: ${config.verify.captcha ? 'เปิด' : 'ปิด'} • อายุบัญชีขั้นต่ำ ${config.verify.minAccountAgeDays} วัน`,
          ].join('\n'),
        },
        {
          name: '🤖 สิทธิ์ของบอท',
          value: [
            guild.members.me.permissions.has(PermissionFlagsBits.ManageChannels) ? '✅ Manage Channels' : '❌ Manage Channels',
            guild.members.me.permissions.has(PermissionFlagsBits.ManageRoles) ? '✅ Manage Roles' : '❌ Manage Roles',
            guild.members.me.permissions.has(PermissionFlagsBits.ManageMessages) ? '✅ Manage Messages' : '❌ Manage Messages',
          ].join('\n'),
        },
      );

    return interaction.reply({ embeds: [embed], flags: MessageFlags.Ephemeral });
  },
};
