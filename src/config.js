const fs = require('node:fs');
const path = require('node:path');

const configPath = path.join(__dirname, '..', 'config.json');

function load() {
  const raw = fs.readFileSync(configPath, 'utf8');
  return JSON.parse(raw);
}

const config = load();

// ให้เรียกใช้ค่าที่แก้ใน config.json ได้โดยไม่ต้องรีสตาร์ทบอท (เรียก config.reload())
config.reload = () => Object.assign(config, load());

module.exports = config;
