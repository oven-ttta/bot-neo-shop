const fs = require('node:fs');
const path = require('node:path');

const dataDir = path.join(__dirname, '..', '..', 'data');
const dataFile = path.join(dataDir, 'store.json');

const defaults = { counter: 0, tickets: {}, verified: {} };

function read() {
  try {
    return { ...defaults, ...JSON.parse(fs.readFileSync(dataFile, 'utf8')) };
  } catch {
    return { ...defaults };
  }
}

let state = read();
let writeTimer = null;

function save() {
  // เขียนแบบหน่วงเล็กน้อย กันเขียนไฟล์ถี่เกินไปตอนมีคนกดพร้อมกัน
  if (writeTimer) return;
  writeTimer = setTimeout(() => {
    writeTimer = null;
    fs.mkdirSync(dataDir, { recursive: true });
    fs.writeFileSync(dataFile, JSON.stringify(state, null, 2));
  }, 200);
}

module.exports = {
  nextTicketNumber() {
    state.counter += 1;
    save();
    return state.counter;
  },

  addTicket(channelId, data) {
    state.tickets[channelId] = { ...data, createdAt: Date.now() };
    save();
  },

  getTicket(channelId) {
    return state.tickets[channelId] ?? null;
  },

  updateTicket(channelId, patch) {
    if (!state.tickets[channelId]) return null;
    Object.assign(state.tickets[channelId], patch);
    save();
    return state.tickets[channelId];
  },

  removeTicket(channelId) {
    if (!state.tickets[channelId]) return false;
    delete state.tickets[channelId];
    save();
    return true;
  },

  /** ตั๋วที่ยังเปิดอยู่จริงของผู้ใช้คนนี้ (เช็คกับห้องที่ยังมีอยู่ในเซิร์ฟเวอร์) */
  openTicketsOf(guild, userId) {
    const result = [];
    for (const [channelId, ticket] of Object.entries(state.tickets)) {
      if (ticket.ownerId !== userId) continue;
      if (!guild.channels.cache.has(channelId)) {
        delete state.tickets[channelId];
        save();
        continue;
      }
      result.push({ channelId, ...ticket });
    }
    return result;
  },

  /** ตั๋วที่เปิดอยู่ทั้งหมด (เรียงจากใหม่ไปเก่า) */
  allOpenTickets() {
    return Object.entries(state.tickets)
      .map(([channelId, ticket]) => ({ channelId, ...ticket }))
      .sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0));
  },

  markVerified(userId) {
    state.verified[userId] = Date.now();
    save();
  },

  verifiedCount() {
    return Object.keys(state.verified).length;
  },

  /** รายการยืนยันล่าสุด (userId + เวลา) */
  recentVerified(limit = 15) {
    return Object.entries(state.verified)
      .map(([userId, at]) => ({ userId, at }))
      .sort((a, b) => b.at - a.at)
      .slice(0, limit);
  },

  stats() {
    const tickets = Object.values(state.tickets);
    const byPriority = {};
    for (const ticket of tickets) {
      const key = ticket.priority ?? 'unset';
      byPriority[key] = (byPriority[key] ?? 0) + 1;
    }
    return {
      total: state.counter,
      open: tickets.length,
      claimed: tickets.filter((ticket) => ticket.claimedBy).length,
      verified: Object.keys(state.verified).length,
      byPriority,
    };
  },
};
