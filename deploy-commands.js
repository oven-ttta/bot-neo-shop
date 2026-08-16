require('dotenv').config();

const fs = require('node:fs');
const path = require('node:path');
const { REST, Routes } = require('discord.js');

const { DISCORD_TOKEN, DISCORD_CLIENT_ID, DISCORD_GUILD_ID } = process.env;

if (!DISCORD_TOKEN || !DISCORD_CLIENT_ID) {
  console.error('❌ ต้องมี DISCORD_TOKEN และ DISCORD_CLIENT_ID ในไฟล์ .env ก่อนครับ');
  process.exit(1);
}

const commands = [];
const commandsPath = path.join(__dirname, 'src', 'commands');

for (const file of fs.readdirSync(commandsPath).filter((f) => f.endsWith('.js'))) {
  const command = require(path.join(commandsPath, file));
  if (command?.data) commands.push(command.data.toJSON());
}

const rest = new REST().setToken(DISCORD_TOKEN);

(async () => {
  try {
    const route = DISCORD_GUILD_ID
      ? Routes.applicationGuildCommands(DISCORD_CLIENT_ID, DISCORD_GUILD_ID)
      : Routes.applicationCommands(DISCORD_CLIENT_ID);

    console.log(`⏳ กำลังลงทะเบียน ${commands.length} คำสั่ง (${DISCORD_GUILD_ID ? 'เฉพาะเซิร์ฟเวอร์' : 'global'})...`);
    const data = await rest.put(route, { body: commands });

    console.log(`✅ ลงทะเบียนสำเร็จ ${data.length} คำสั่ง: ${data.map((c) => `/${c.name}`).join(', ')}`);
    if (!DISCORD_GUILD_ID) console.log('ℹ️  คำสั่งแบบ global อาจใช้เวลาถึง 1 ชั่วโมงกว่าจะขึ้นในทุกเซิร์ฟเวอร์');
  } catch (error) {
    console.error('❌ ลงทะเบียนคำสั่งไม่สำเร็จ:', error);
    process.exit(1);
  }
})();
