const { SlashCommandBuilder, MessageFlags } = require('discord.js');
const tickets = require('../handlers/tickets');
const store = require('../utils/store');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('ticket')
    .setDescription('จัดการห้องตั๋ว')
    .setDMPermission(false)
    .addSubcommand((sub) =>
      sub
        .setName('add')
        .setDescription('เพิ่มสมาชิกเข้าห้องตั๋วนี้')
        .addUserOption((option) => option.setName('สมาชิก').setDescription('คนที่จะเพิ่ม').setRequired(true)),
    )
    .addSubcommand((sub) =>
      sub
        .setName('remove')
        .setDescription('นำสมาชิกออกจากห้องตั๋วนี้')
        .addUserOption((option) => option.setName('สมาชิก').setDescription('คนที่จะนำออก').setRequired(true)),
    )
    .addSubcommand((sub) =>
      sub
        .setName('rename')
        .setDescription('เปลี่ยนชื่อห้องตั๋วนี้')
        .addStringOption((option) => option.setName('ชื่อ').setDescription('ชื่อใหม่').setRequired(true)),
    )
    .addSubcommand((sub) => sub.setName('close').setDescription('ปิดตั๋วนี้ทันที (บันทึกบทสนทนาแล้วลบห้อง)'))
    .addSubcommand((sub) => sub.setName('stats').setDescription('ดูสถิติตั๋วทั้งหมด')),

  async execute(interaction) {
    const sub = interaction.options.getSubcommand();

    if (sub === 'stats') {
      const { total, open } = store.stats();
      return interaction.reply({
        content: `📊 ตั๋วทั้งหมดตั้งแต่เริ่มระบบ: **${total}** • เปิดอยู่ตอนนี้: **${open}**`,
        flags: MessageFlags.Ephemeral,
      });
    }

    switch (sub) {
      case 'add':
        return tickets.addMember(interaction, interaction.options.getUser('สมาชิก'));
      case 'remove':
        return tickets.removeMember(interaction, interaction.options.getUser('สมาชิก'));
      case 'rename':
        return tickets.renameTicket(interaction, interaction.options.getString('ชื่อ'));
      case 'close':
        return tickets.closeTicket(interaction);
      default:
        return interaction.reply({ content: '❌ ไม่รู้จักคำสั่งย่อยนี้', flags: MessageFlags.Ephemeral });
    }
  },
};
