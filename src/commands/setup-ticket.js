const { SlashCommandBuilder, PermissionFlagsBits, MessageFlags } = require('discord.js');
const tickets = require('../handlers/tickets');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('setup-ticket')
    .setDescription('ส่งแผงเปิดตั๋ว (Ticket Panel) ลงในห้อง')
    .addChannelOption((option) =>
      option.setName('ห้อง').setDescription('ห้องที่ต้องการส่งแผง (ไม่ระบุ = ห้องปัจจุบัน)'),
    )
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .setDMPermission(false),

  async execute(interaction) {
    const channel = interaction.options.getChannel('ห้อง') ?? interaction.channel;

    if (!channel.isTextBased?.()) {
      return interaction.reply({ content: '❌ ต้องเป็นห้องข้อความเท่านั้น', flags: MessageFlags.Ephemeral });
    }

    await channel.send(tickets.buildPanel());
    return interaction.reply({ content: `✅ ส่งแผงเปิดตั๋วไปที่ ${channel} แล้ว`, flags: MessageFlags.Ephemeral });
  },
};
