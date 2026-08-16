/** ตัวช่วยสร้าง HTML — escape + layout ร่วม */

function esc(value = '') {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

const STYLE = `
  :root{
    --bg:#0b0d12; --panel:#151922; --panel2:#1b202b; --line:#262c3a;
    --text:#e6e9ef; --muted:#8b93a7; --brand:#5865f2; --brand2:#7d8bff;
    --ok:#57f287; --warn:#e67e22; --danger:#ed4245;
  }
  *{box-sizing:border-box}
  body{margin:0;background:var(--bg);color:var(--text);
    font-family:"Segoe UI","Noto Sans Thai",system-ui,sans-serif;font-size:15px;line-height:1.5}
  a{color:var(--brand2);text-decoration:none}
  a:hover{text-decoration:underline}
  .topbar{display:flex;align-items:center;gap:14px;padding:14px 24px;
    background:var(--panel);border-bottom:1px solid var(--line);position:sticky;top:0;z-index:5}
  .brand{font-weight:700;font-size:18px;display:flex;align-items:center;gap:8px}
  .dot{width:9px;height:9px;border-radius:50%;background:var(--ok);box-shadow:0 0 8px var(--ok)}
  .nav{display:flex;gap:6px;margin-left:12px;flex-wrap:wrap}
  .nav a{padding:6px 12px;border-radius:8px;color:var(--muted)}
  .nav a.active,.nav a:hover{background:var(--panel2);color:var(--text);text-decoration:none}
  .spacer{flex:1}
  .wrap{max-width:1040px;margin:0 auto;padding:24px}
  h1{font-size:22px;margin:0 0 4px}
  .sub{color:var(--muted);margin:0 0 20px;font-size:14px}
  .grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:14px;margin-bottom:24px}
  .card{background:var(--panel);border:1px solid var(--line);border-radius:14px;padding:18px}
  .stat .n{font-size:30px;font-weight:700}
  .stat .l{color:var(--muted);font-size:13px;margin-top:2px}
  .panel{background:var(--panel);border:1px solid var(--line);border-radius:14px;padding:20px;margin-bottom:20px}
  .panel h2{font-size:16px;margin:0 0 14px;display:flex;align-items:center;gap:8px}
  table{width:100%;border-collapse:collapse;font-size:14px}
  th,td{text-align:left;padding:10px 12px;border-bottom:1px solid var(--line)}
  th{color:var(--muted);font-weight:600;font-size:12px;text-transform:uppercase;letter-spacing:.03em}
  tr:last-child td{border-bottom:none}
  .tag{display:inline-block;padding:2px 9px;border-radius:20px;font-size:12px;font-weight:600}
  label{display:block;font-size:13px;color:var(--muted);margin:12px 0 5px}
  input,select,textarea{width:100%;background:var(--panel2);border:1px solid var(--line);color:var(--text);
    border-radius:9px;padding:10px 12px;font:inherit}
  input:focus,select:focus,textarea:focus{outline:none;border-color:var(--brand)}
  textarea{min-height:90px;resize:vertical;font-family:ui-monospace,Consolas,monospace;font-size:13px}
  .row{display:flex;gap:14px;flex-wrap:wrap}
  .row>div{flex:1;min-width:200px}
  .btn{display:inline-flex;align-items:center;gap:6px;background:var(--brand);color:#fff;border:none;
    border-radius:9px;padding:10px 16px;font:inherit;font-weight:600;cursor:pointer}
  .btn:hover{filter:brightness(1.1)}
  .btn.sm{padding:6px 12px;font-size:13px}
  .btn.ghost{background:var(--panel2);border:1px solid var(--line)}
  .btn.danger{background:var(--danger)}
  .btn.ok{background:var(--ok);color:#0b0d12}
  .flash{padding:12px 16px;border-radius:10px;margin-bottom:18px;font-size:14px}
  .flash.ok{background:rgba(87,242,135,.12);border:1px solid var(--ok);color:var(--ok)}
  .flash.err{background:rgba(237,66,69,.12);border:1px solid var(--danger);color:#ff9a9c}
  .muted{color:var(--muted)}
  .center{min-height:100vh;display:grid;place-items:center;padding:24px}
  .login{width:100%;max-width:360px}
  .login .brand{justify-content:center;margin-bottom:6px;font-size:22px}
  code{background:var(--panel2);padding:1px 6px;border-radius:5px;font-size:13px}
  .hint{font-size:12px;color:var(--muted);margin-top:4px}
`;

function layout({ title, active, body, botTag, guildName }) {
  const links = [
    ['/', 'ภาพรวม', 'home'],
    ['/tickets', 'ตั๋วที่เปิดอยู่', 'tickets'],
    ['/verified', 'สมาชิกที่ยืนยัน', 'verified'],
    ['/config', 'ตั้งค่า', 'config'],
    ['/panels', 'ส่งแผง', 'panels'],
  ];
  const nav = links
    .map(([href, label, key]) => `<a href="${href}" class="${active === key ? 'active' : ''}">${esc(label)}</a>`)
    .join('');

  return `<!doctype html><html lang="th"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)} • NEO SHOP</title><style>${STYLE}</style></head><body>
<div class="topbar">
  <span class="brand"><span class="dot"></span> NEO SHOP</span>
  <nav class="nav">${nav}</nav>
  <span class="spacer"></span>
  <span class="muted" style="font-size:13px">${esc(botTag ?? '')}${guildName ? ' • ' + esc(guildName) : ''}</span>
  <a href="/logout" class="btn ghost sm">ออกจากระบบ</a>
</div>
<div class="wrap">${body}</div>
</body></html>`;
}

module.exports = { esc, layout };
