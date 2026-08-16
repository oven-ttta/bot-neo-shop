const fs = require('node:fs');
const path = require('node:path');
const express = require('express');
const session = require('express-session');
const { ChannelType } = require('discord.js');

const config = require('../config');
const store = require('../utils/store');
const tickets = require('../handlers/tickets');
const verify = require('../handlers/verify');
const { esc, layout } = require('./html');

const configPath = path.join(__dirname, '..', '..', 'config.json');
const startedAt = Date.now();

function fmtUptime(ms) {
  const s = Math.floor(ms / 1000);
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  return `${d ? d + 'ว ' : ''}${h}ชม ${m}น`;
}

function flash(req) {
  if (req.query.ok) return `<div class="flash ok">✅ ${esc(req.query.ok)}</div>`;
  if (req.query.err) return `<div class="flash err">❌ ${esc(req.query.err)}</div>`;
  return '';
}

/**
 * เริ่มหน้าเว็บ dashboard
 * @param {import('discord.js').Client} client
 */
function startDashboard(client) {
  const port = Number(process.env.DASHBOARD_PORT) || 3000;
  const password = process.env.DASHBOARD_PASSWORD;

  if (!password) {
    console.warn('⚠️  ไม่ได้ตั้ง DASHBOARD_PASSWORD ใน .env — หน้าเว็บจัดการถูกปิดไว้เพื่อความปลอดภัย');
    return;
  }

  const app = express();
  app.use(express.urlencoded({ extended: false }));
  app.use(
    session({
      secret: process.env.SESSION_SECRET || 'neo-shop-dashboard-secret-change-me',
      resave: false,
      saveUninitialized: false,
      cookie: { httpOnly: true, sameSite: 'lax', maxAge: 12 * 3600 * 1000 },
    }),
  );

  const guild = () => client.guilds.cache.get(process.env.DISCORD_GUILD_ID) ?? client.guilds.cache.first();

  const chrome = (opts) => layout({ ...opts, botTag: client.user?.tag, guildName: guild()?.name });

  const requireLogin = (req, res, next) => {
    if (req.session?.authed) return next();
    return res.redirect('/login');
  };

  /* --------------------------------------------------------------- login */

  app.get('/login', (req, res) => {
    if (req.session?.authed) return res.redirect('/');
    const err = req.query.err ? `<div class="flash err">❌ ${esc(req.query.err)}</div>` : '';
    res.send(`<!doctype html><html lang="th"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>เข้าสู่ระบบ • NEO SHOP</title></head>
<body style="margin:0;background:#0b0d12;color:#e6e9ef;font-family:'Segoe UI','Noto Sans Thai',system-ui,sans-serif">
<div style="min-height:100vh;display:grid;place-items:center;padding:24px">
  <form method="post" action="/login" style="width:100%;max-width:360px;background:#151922;border:1px solid #262c3a;border-radius:16px;padding:28px">
    <div style="text-align:center;font-weight:700;font-size:22px;margin-bottom:6px">🛡️ NEO SHOP</div>
    <div style="text-align:center;color:#8b93a7;font-size:14px;margin-bottom:18px">แผงควบคุมบอท</div>
    ${err}
    <label style="display:block;font-size:13px;color:#8b93a7;margin-bottom:6px">รหัสผ่าน</label>
    <input type="password" name="password" autofocus required
      style="width:100%;background:#1b202b;border:1px solid #262c3a;color:#e6e9ef;border-radius:9px;padding:11px 12px;font-size:15px;box-sizing:border-box">
    <button type="submit" style="width:100%;margin-top:16px;background:#5865f2;color:#fff;border:none;border-radius:9px;padding:11px;font-size:15px;font-weight:600;cursor:pointer">เข้าสู่ระบบ</button>
  </form>
</div></body></html>`);
  });

  app.post('/login', (req, res) => {
    if (req.body.password === password) {
      req.session.authed = true;
      return res.redirect('/');
    }
    return res.redirect('/login?err=' + encodeURIComponent('รหัสผ่านไม่ถูกต้อง'));
  });

  app.get('/logout', (req, res) => req.session.destroy(() => res.redirect('/login')));

  app.use(requireLogin);

  /* ------------------------------------------------------------ overview */

  app.get('/', (req, res) => {
    const s = store.stats();
    const g = guild();
    const cards = [
      ['ตั๋วทั้งหมด', s.total, 'var(--brand2)'],
      ['เปิดอยู่ตอนนี้', s.open, 'var(--warn)'],
      ['รับเรื่องแล้ว', s.claimed, 'var(--ok)'],
      ['ยืนยันตัวตนแล้ว', s.verified, 'var(--ok)'],
      ['สมาชิกในเซิร์ฟ', g?.memberCount ?? '-', 'var(--text)'],
      ['ออนไลน์มาแล้ว', fmtUptime(Date.now() - startedAt), 'var(--muted)'],
    ]
      .map(
        ([l, n, c]) =>
          `<div class="card stat"><div class="n" style="color:${c}">${esc(n)}</div><div class="l">${esc(l)}</div></div>`,
      )
      .join('');

    const priorities = config.ticket.priorities ?? [];
    const byPrio = priorities
      .map((p) => {
        const count = s.byPriority[p.key] ?? 0;
        return `<tr><td>${p.emoji} ${esc(p.label)}</td><td><b>${count}</b></td></tr>`;
      })
      .join('');

    const configOk =
      config.verify.roleId && config.ticket.categoryId && (config.ticket.staffRoleIds ?? []).length;
    const health = configOk
      ? '<span class="tag" style="background:rgba(87,242,135,.15);color:var(--ok)">พร้อมใช้งาน</span>'
      : '<span class="tag" style="background:rgba(230,126,34,.15);color:var(--warn)">ตั้งค่ายังไม่ครบ</span>';

    const body = `
      <h1>ภาพรวม</h1>
      <p class="sub">สถานะบอทและสถิติการใช้งาน</p>
      ${flash(req)}
      <div class="grid">${cards}</div>
      <div class="row">
        <div class="panel"><h2>🎫 ตั๋วแยกตามความสำคัญ</h2>
          <table><tbody>${byPrio || '<tr><td class="muted">ไม่มีข้อมูล</td></tr>'}</tbody></table></div>
        <div class="panel"><h2>⚙️ สถานะการตั้งค่า ${health}</h2>
          <table><tbody>
            <tr><td>ยศผู้ยืนยัน</td><td>${config.verify.roleId ? '✅' : '⚪ ยังไม่ตั้ง'}</td></tr>
            <tr><td>หมวดหมู่ห้องตั๋ว</td><td>${config.ticket.categoryId ? '✅' : '⚪ ยังไม่ตั้ง'}</td></tr>
            <tr><td>ยศทีมงาน</td><td>${(config.ticket.staffRoleIds ?? []).length ? '✅' : '⚪ ยังไม่ตั้ง'}</td></tr>
            <tr><td>Captcha</td><td>${config.verify.captcha ? 'เปิด' : 'ปิด'}</td></tr>
          </tbody></table></div>
      </div>`;
    res.send(chrome({ title: 'ภาพรวม', active: 'home', body }));
  });

  /* ------------------------------------------------------------- tickets */

  app.get('/tickets', (req, res) => {
    const g = guild();
    const list = store.allOpenTickets();
    const rows = list
      .map((t) => {
        const cat = tickets.findCategory(t.categoryKey);
        const prio = tickets.findPriority(t.priority);
        const exists = g?.channels.cache.has(t.channelId);
        const num = `#${String(t.number).padStart(4, '0')}`;
        return `<tr>
          <td><b>${num}</b></td>
          <td>${cat ? cat.emoji + ' ' + esc(cat.label) : esc(t.categoryKey)}</td>
          <td>${esc((t.subject ?? '-').slice(0, 40))}</td>
          <td>${prio ? prio.emoji + ' ' + esc(prio.label) : '-'}</td>
          <td>${t.claimedBy ? '🟢 รับแล้ว' : '🟡 รอ'}</td>
          <td><a href="https://discord.com/channels/${esc(g?.id)}/${esc(t.channelId)}" target="_blank">เปิดห้อง</a></td>
          <td>
            <form method="post" action="/tickets/${esc(t.channelId)}/close" style="margin:0"
              onsubmit="return confirm('ยืนยันปิดตั๋ว ${num}?')">
              <button class="btn danger sm" ${exists ? '' : 'title="ห้องถูกลบไปแล้ว"'}>ปิด</button>
            </form>
          </td></tr>`;
      })
      .join('');

    const body = `
      <h1>ตั๋วที่เปิดอยู่</h1>
      <p class="sub">${list.length} ห้อง</p>
      ${flash(req)}
      <div class="panel">
        <table>
          <thead><tr><th>เลข</th><th>หัวข้อ</th><th>รายละเอียด</th><th>ความสำคัญ</th><th>สถานะ</th><th></th><th></th></tr></thead>
          <tbody>${rows || '<tr><td colspan="7" class="muted">ยังไม่มีตั๋วที่เปิดอยู่</td></tr>'}</tbody>
        </table>
      </div>`;
    res.send(chrome({ title: 'ตั๋ว', active: 'tickets', body }));
  });

  app.post('/tickets/:channelId/close', async (req, res) => {
    const result = await tickets
      .closeTicketByChannel(client, req.params.channelId, 'แดชบอร์ด')
      .catch((e) => ({ ok: false, reason: String(e) }));
    const msg = result.ok
      ? encodeURIComponent(`ปิดตั๋ว #${String(result.number).padStart(4, '0')} แล้ว`)
      : encodeURIComponent('ปิดตั๋วไม่สำเร็จ: ' + (result.reason ?? 'unknown'));
    res.redirect('/tickets?' + (result.ok ? 'ok=' : 'err=') + msg);
  });

  /* ------------------------------------------------------------ verified */

  app.get('/verified', async (req, res) => {
    const recent = store.recentVerified(30);
    const rows = (
      await Promise.all(
        recent.map(async (v) => {
          const user = await client.users.fetch(v.userId).catch(() => null);
          const when = `<t:${Math.floor(v.at / 1000)}>`;
          return `<tr>
            <td>${user ? esc(user.tag) : '<span class="muted">ไม่พบผู้ใช้</span>'}</td>
            <td class="muted">${esc(v.userId)}</td>
            <td>${new Date(v.at).toLocaleString('th-TH', { timeZone: 'Asia/Bangkok' })}</td>
          </tr>`;
        }),
      )
    ).join('');

    const body = `
      <h1>สมาชิกที่ยืนยันแล้ว</h1>
      <p class="sub">ทั้งหมด ${store.verifiedCount()} คน • แสดง ${recent.length} รายการล่าสุด</p>
      <div class="panel">
        <table><thead><tr><th>ผู้ใช้</th><th>ID</th><th>เวลา</th></tr></thead>
        <tbody>${rows || '<tr><td colspan="3" class="muted">ยังไม่มีข้อมูล</td></tr>'}</tbody></table>
      </div>`;
    res.send(chrome({ title: 'สมาชิกที่ยืนยัน', active: 'verified', body }));
  });

  /* -------------------------------------------------------------- config */

  app.get('/config', (req, res) => {
    const c = config;
    const opt = (val, cur) => `<option value="${esc(val)}" ${val === cur ? 'selected' : ''}>${esc(val)}</option>`;
    const prioOpts = (c.ticket.priorities ?? [])
      .map((p) => `<option value="${esc(p.key)}" ${p.key === c.ticket.defaultPriority ? 'selected' : ''}>${p.emoji} ${esc(p.label)}</option>`)
      .join('');

    const body = `
      <h1>ตั้งค่า</h1>
      <p class="sub">แก้แล้วบันทึกได้ทันที ไม่ต้องรีสตาร์ทบอท</p>
      ${flash(req)}
      <form method="post" action="/config">
        <div class="panel"><h2>🏷️ ทั่วไป</h2>
          <div class="row">
            <div><label>ชื่อร้าน</label><input name="brandName" value="${esc(c.brandName)}"></div>
            <div><label>สี embed (hex)</label><input name="embedColor" value="${esc(c.embedColor)}"></div>
          </div>
        </div>
        <div class="panel"><h2>🎫 ระบบตั๋ว</h2>
          <div class="row">
            <div><label>เปิดตั๋วได้สูงสุด/คน</label><input type="number" min="1" name="maxOpenPerUser" value="${esc(c.ticket.maxOpenPerUser)}"></div>
            <div><label>หน่วงก่อนลบห้อง (วินาที)</label><input type="number" min="0" name="closeDelaySeconds" value="${esc(c.ticket.closeDelaySeconds)}"></div>
            <div><label>ความสำคัญเริ่มต้น</label><select name="defaultPriority">${prioOpts}</select></div>
          </div>
          <div class="row">
            <div><label>ให้เฉพาะทีมงานปรับความสำคัญ</label><select name="priorityStaffOnly">${opt('true', String(c.ticket.priorityStaffOnly))}${opt('false', String(c.ticket.priorityStaffOnly))}</select></div>
            <div><label>ส่ง transcript ให้เจ้าของตั๋วทาง DM</label><select name="dmTranscriptToOwner">${opt('true', String(c.ticket.dmTranscriptToOwner))}${opt('false', String(c.ticket.dmTranscriptToOwner))}</select></div>
          </div>
        </div>
        <div class="panel"><h2>✅ ระบบยืนยันตัวตน</h2>
          <div class="row">
            <div><label>เปิด Captcha</label><select name="captcha">${opt('true', String(c.verify.captcha))}${opt('false', String(c.verify.captcha))}</select></div>
            <div><label>อายุบัญชีขั้นต่ำ (วัน)</label><input type="number" min="0" name="minAccountAgeDays" value="${esc(c.verify.minAccountAgeDays)}"></div>
            <div><label>ให้ยศ "ยังไม่ยืนยัน" ตอนเข้าเซิร์ฟ</label><select name="autoRoleOnJoin">${opt('true', String(c.verify.autoRoleOnJoin))}${opt('false', String(c.verify.autoRoleOnJoin))}</select></div>
          </div>
          <label>กฎเซิร์ฟเวอร์ (บรรทัดละ 1 ข้อ)</label>
          <textarea name="rules">${esc((c.verify.rules ?? []).join('\n'))}</textarea>
        </div>
        <button class="btn ok">💾 บันทึกการตั้งค่า</button>
      </form>

      <form method="post" action="/config/raw" style="margin-top:24px"
        onsubmit="return confirm('บันทึก config.json แบบดิบ? ระวังรูปแบบ JSON ต้องถูกต้อง')">
        <div class="panel"><h2>🧩 แก้ config.json ตรง ๆ (ขั้นสูง)</h2>
          <p class="hint">แก้ได้ทุกอย่างรวมถึงหัวข้อตั๋ว/ระดับความสำคัญ — ต้องเป็น JSON ที่ถูกต้อง</p>
          <textarea name="raw" style="min-height:280px">${esc(JSON.stringify(readConfigFile(), null, 2))}</textarea>
          <button class="btn ghost" style="margin-top:12px">💾 บันทึกแบบดิบ</button>
        </div>
      </form>`;
    res.send(chrome({ title: 'ตั้งค่า', active: 'config', body }));
  });

  app.post('/config', (req, res) => {
    try {
      const data = readConfigFile();
      const b = req.body;
      const bool = (v) => v === 'true';

      data.brandName = b.brandName?.trim() || data.brandName;
      data.embedColor = b.embedColor?.trim() || data.embedColor;
      data.ticket.maxOpenPerUser = Math.max(1, parseInt(b.maxOpenPerUser, 10) || data.ticket.maxOpenPerUser);
      data.ticket.closeDelaySeconds = Math.max(0, parseInt(b.closeDelaySeconds, 10) || 0);
      data.ticket.defaultPriority = b.defaultPriority || data.ticket.defaultPriority;
      data.ticket.priorityStaffOnly = bool(b.priorityStaffOnly);
      data.ticket.dmTranscriptToOwner = bool(b.dmTranscriptToOwner);
      data.verify.captcha = bool(b.captcha);
      data.verify.minAccountAgeDays = Math.max(0, parseInt(b.minAccountAgeDays, 10) || 0);
      data.verify.autoRoleOnJoin = bool(b.autoRoleOnJoin);
      data.verify.rules = (b.rules ?? '')
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean);

      writeConfigFile(data);
      config.reload();
      res.redirect('/config?ok=' + encodeURIComponent('บันทึกและโหลดใหม่แล้ว'));
    } catch (error) {
      res.redirect('/config?err=' + encodeURIComponent('บันทึกไม่สำเร็จ: ' + error.message));
    }
  });

  app.post('/config/raw', (req, res) => {
    try {
      const parsed = JSON.parse(req.body.raw);
      writeConfigFile(parsed);
      config.reload();
      res.redirect('/config?ok=' + encodeURIComponent('บันทึก config.json แล้ว'));
    } catch (error) {
      res.redirect('/config?err=' + encodeURIComponent('JSON ไม่ถูกต้อง: ' + error.message));
    }
  });

  /* -------------------------------------------------------------- panels */

  app.get('/panels', (req, res) => {
    const g = guild();
    const channels = g
      ? [...g.channels.cache.filter((ch) => ch.type === ChannelType.GuildText).values()].sort(
          (a, b) => a.rawPosition - b.rawPosition,
        )
      : [];
    const options = channels.map((ch) => `<option value="${esc(ch.id)}">#${esc(ch.name)}</option>`).join('');

    const body = `
      <h1>ส่งแผง</h1>
      <p class="sub">ส่งแผงเปิดตั๋ว / แผงยืนยันตัวตน ไปยังห้องที่เลือก</p>
      ${flash(req)}
      <div class="row">
        <form method="post" action="/panels/send" class="panel" style="flex:1">
          <h2>🎫 แผงเปิดตั๋ว</h2>
          <input type="hidden" name="type" value="ticket">
          <label>ส่งไปที่ห้อง</label><select name="channelId" required>${options}</select>
          <button class="btn" style="margin-top:14px">ส่งแผงเปิดตั๋ว</button>
        </form>
        <form method="post" action="/panels/send" class="panel" style="flex:1">
          <h2>✅ แผงยืนยันตัวตน</h2>
          <input type="hidden" name="type" value="verify">
          <label>ส่งไปที่ห้อง</label><select name="channelId" required>${options}</select>
          <button class="btn" style="margin-top:14px">ส่งแผงยืนยันตัวตน</button>
        </form>
      </div>`;
    res.send(chrome({ title: 'ส่งแผง', active: 'panels', body }));
  });

  app.post('/panels/send', async (req, res) => {
    try {
      const channel = await client.channels.fetch(req.body.channelId);
      const payload = req.body.type === 'verify' ? verify.buildPanel() : tickets.buildPanel();
      await channel.send(payload);
      res.redirect('/panels?ok=' + encodeURIComponent(`ส่งแผงไปที่ #${channel.name} แล้ว`));
    } catch (error) {
      res.redirect('/panels?err=' + encodeURIComponent('ส่งไม่สำเร็จ: ' + error.message));
    }
  });

  app.use((req, res) => res.status(404).send('ไม่พบหน้านี้ — <a href="/">กลับหน้าหลัก</a>'));

  app.listen(port, () => {
    console.log(`🖥️  หน้าเว็บจัดการเปิดที่ http://localhost:${port}`);
  });
}

/* --------------------------------------------------------------- helpers */

function readConfigFile() {
  return JSON.parse(fs.readFileSync(configPath, 'utf8'));
}

function writeConfigFile(data) {
  fs.writeFileSync(configPath, `${JSON.stringify(data, null, 2)}\n`, 'utf8');
}

module.exports = { startDashboard };
