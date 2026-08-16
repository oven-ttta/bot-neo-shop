# NEO SHOP Bot — ระบบเปิดตั๋ว + ยืนยันตัวตน (Discord)

บอท Discord ภาษาไทย เขียนด้วย **discord.js v14** ประกอบด้วย 2 ระบบหลัก

| ระบบ | ความสามารถ |
|---|---|
| 🎫 **Ticket** | แผงปุ่มเลือกหัวข้อ → กรอกฟอร์ม → สร้างห้องส่วนตัว, ปุ่มรับเรื่อง/ปิดตั๋ว/บันทึกสนทนา, **เมนูปรับระดับความสำคัญ**, transcript เป็นไฟล์ HTML, ส่ง log, จำกัดจำนวนตั๋วต่อคน |
| ✅ **Verify** | แผงปุ่มยืนยันตัวตน, captcha สุ่มรหัส + modal, กันบัญชีสร้างใหม่, ให้/ถอดยศอัตโนมัติ, ส่ง log |
| 🖥️ **Dashboard** | หน้าเว็บจัดการ (ล็อกอินด้วยรหัสผ่าน) — ดูสถิติ, ดู/ปิดตั๋วที่เปิดอยู่, ดูสมาชิกที่ยืนยัน, แก้ config สด, ส่งแผงจากเว็บ |

---

## 1. ติดตั้ง

```bash
npm install
```

ต้องใช้ Node.js 18 ขึ้นไป (เช็คด้วย `node -v`)

## 2. สร้างบอทใน Discord

1. เข้า https://discord.com/developers/applications → **New Application**
2. เมนู **Bot** → **Reset Token** → คัดลอกโทเคน
3. ในหน้า **Bot** เปิดสวิตช์ **Privileged Gateway Intents** ทั้ง 2 อัน:
   - ✅ **SERVER MEMBERS INTENT** (จำเป็นสำหรับระบบ verify)
   - ✅ **MESSAGE CONTENT INTENT** (จำเป็นสำหรับ transcript)
4. เมนู **OAuth2 → URL Generator** เลือก scope `bot` + `applications.commands`
   สิทธิ์ที่ต้องติ๊ก: `Manage Roles`, `Manage Channels`, `Manage Messages`, `View Channels`,
   `Send Messages`, `Embed Links`, `Attach Files`, `Read Message History`
5. เปิดลิงก์ที่ได้ → เชิญบอทเข้าเซิร์ฟเวอร์

> ⚠️ **สำคัญ**: ไปที่ Server Settings → Roles แล้วลาก **ยศของบอทให้อยู่เหนือ** ยศที่บอทต้องแจก
> ไม่งั้นระบบ verify จะให้ยศไม่สำเร็จ

## 3. ตั้งค่า `.env`

คัดลอก `.env.example` เป็น `.env` แล้วกรอก

```env
DISCORD_TOKEN=โทเคนของบอท
DISCORD_CLIENT_ID=Application ID
DISCORD_GUILD_ID=ID เซิร์ฟเวอร์ของคุณ

# หน้าเว็บจัดการ
DASHBOARD_PORT=3100
DASHBOARD_PASSWORD=รหัสผ่านเข้าหน้าเว็บ    # เว้นว่าง = ปิดหน้าเว็บ
SESSION_SECRET=คีย์สุ่ม                    # node -e "console.log(require('crypto').randomBytes(24).toString('hex'))"
```

> วิธีเอา ID: เปิด Discord → User Settings → Advanced → เปิด **Developer Mode**
> จากนั้นคลิกขวาที่เซิร์ฟเวอร์ / ห้อง / ยศ → Copy ID

## 4. ตั้งค่า `config.json`

```jsonc
{
  "ticket": {
    "categoryId":   "ID ของหมวดหมู่ (Category) ที่จะให้สร้างห้องตั๋วไว้ข้างใน",
    "logChannelId": "ID ห้องเก็บ log ตั๋ว",
    "staffRoleIds": ["ID ยศทีมงาน", "ID ยศแอดมิน"],
    "maxOpenPerUser": 1
  },
  "verify": {
    "roleId":           "ID ยศที่ให้เมื่อยืนยันสำเร็จ",
    "unverifiedRoleId": "ID ยศคนที่ยังไม่ยืนยัน (เว้นว่างได้)",
    "autoRoleOnJoin":   false,
    "logChannelId":     "ID ห้องเก็บ log การยืนยัน",
    "captcha":          true,
    "minAccountAgeDays": 3
  }
}
```

หัวข้อตั๋วแก้/เพิ่มได้ในส่วน `ticket.categories` (สูงสุด 25 หัวข้อ, `style` ใช้ได้: `Primary` `Secondary` `Success` `Danger`)

### ระดับความสำคัญ (`ticket.priorities`)

ในห้องตั๋วจะมีเมนูให้เลือกระดับความสำคัญ ปรับได้ใน `config.json`

```jsonc
"defaultPriority": "normal",     // ระดับตอนเปิดตั๋วใหม่
"priorityStaffOnly": true,       // false = ให้เจ้าของตั๋วปรับเองได้ด้วย
"priorities": [
  { "key": "urgent", "label": "ด่วนมาก", "emoji": "🔴", "color": "#ED4245",
    "description": "กระทบการใช้งาน ต้องรีบจัดการ", "ping": true }  // ping = แท็กทีมงานเมื่อตั้งระดับนี้
]
```

เปลี่ยนระดับแล้วบอทจะ: อัปเดต field "ความสำคัญ" + เปลี่ยนสี embed → แจ้งในห้อง (แท็กทีมงานถ้า `ping: true`) → ส่ง log

## 5. ลงทะเบียนคำสั่ง + เปิดบอท

```bash
npm run deploy   # ลงทะเบียน slash commands (รันครั้งเดียว หรือทุกครั้งที่แก้ชื่อ/ออปชันคำสั่ง)
npm start        # เปิดบอท
```

## 6. ใช้งาน

```
/setup-ticket [ห้อง]   → ส่งแผงเปิดตั๋ว
/setup-verify [ห้อง]   → ส่งแผงยืนยันตัวตน
/admin check          → ตรวจว่าตั้งค่า ID / สิทธิ์ครบหรือยัง (แนะนำให้รันก่อนใช้จริง)
```

## 7. หน้าเว็บจัดการ (Dashboard)

หน้าเว็บรันอยู่ในโปรเซสเดียวกับบอท (เปิดพร้อม `npm start`) เข้าที่:

```
http://localhost:3100
```

ล็อกอินด้วย `DASHBOARD_PASSWORD` ที่ตั้งไว้ใน `.env` แล้วจะจัดการได้ดังนี้

| หน้า | ทำอะไรได้ |
|---|---|
| **ภาพรวม** | สถิติตั๋ว/ยืนยัน, ตั๋วแยกตามความสำคัญ, สถานะการตั้งค่า, uptime |
| **ตั๋วที่เปิดอยู่** | ดูตั๋วทั้งหมด, ลิงก์ไปห้องใน Discord, **ปิดตั๋วจากเว็บ** (มี transcript + log เหมือนปิดในดิสคอร์ด) |
| **สมาชิกที่ยืนยัน** | รายชื่อคนที่ยืนยันตัวตนล่าสุด |
| **ตั้งค่า** | แก้ชื่อร้าน/สี/กฎ/ตัวเลือกต่าง ๆ + แก้ `config.json` แบบดิบ → บันทึกแล้วมีผลทันที |
| **ส่งแผง** | ส่งแผงเปิดตั๋ว / แผงยืนยันตัวตน ไปยังห้องที่เลือกได้จากเว็บ |

> 🔒 ถ้าไม่ตั้ง `DASHBOARD_PASSWORD` หน้าเว็บจะไม่เปิดเลย (ปิดเพื่อความปลอดภัย)
> ⚠️ หน้าเว็บนี้ออกแบบให้ใช้ในเครื่อง (localhost) — ถ้าจะเปิดออกอินเทอร์เน็ต ควรวางหลัง reverse proxy ที่มี HTTPS

### คำสั่งทั้งหมด

| คำสั่ง | ใครใช้ได้ | หน้าที่ |
|---|---|---|
| `/setup-ticket` | Manage Server | ส่งแผงเปิดตั๋ว |
| `/setup-verify` | Manage Server | ส่งแผงยืนยันตัวตน |
| `/ticket add` | ทีมงาน | เพิ่มคนเข้าห้องตั๋ว |
| `/ticket remove` | ทีมงาน | นำคนออกจากห้องตั๋ว |
| `/ticket rename` | ทีมงาน | เปลี่ยนชื่อห้องตั๋ว |
| `/ticket close` | ทีมงาน / เจ้าของตั๋ว | ปิดตั๋ว + บันทึก transcript |
| `/ticket stats` | ทุกคน | ดูจำนวนตั๋วทั้งหมด / ที่เปิดอยู่ |
| `/admin verify-user` | Manage Server | ยืนยันตัวตนให้สมาชิกด้วยมือ |
| `/admin reload` | Manage Server | โหลด `config.json` ใหม่โดยไม่ต้องรีสตาร์ท |
| `/admin check` | Manage Server | ตรวจสอบการตั้งค่าและสิทธิ์ |

---

## โครงสร้างไฟล์

```
index.js              เปิดบอท + กระจาย interaction ไปยัง handler
deploy-commands.js    ลงทะเบียน slash commands
config.json           ค่าตั้งทั้งหมด (ID ห้อง / ยศ / หัวข้อตั๋ว / กฎ)
src/
 ├─ config.js         โหลด config.json (รองรับ reload)
 ├─ commands/         slash commands
 │   ├─ setup-ticket.js
 │   ├─ setup-verify.js
 │   ├─ ticket.js
 │   └─ admin.js
 ├─ handlers/
 │   ├─ tickets.js    ตรรกะระบบตั๋วทั้งหมด
 │   └─ verify.js     ตรรกะระบบยืนยันตัวตน
 ├─ web/
 │   ├─ server.js     หน้าเว็บจัดการ (Express)
 │   └─ html.js       เทมเพลต/สไตล์ของหน้าเว็บ
 └─ utils/
     ├─ store.js      เก็บเลขตั๋ว/ตั๋วที่เปิดอยู่ลง data/store.json
     └─ transcript.js สร้างไฟล์ transcript HTML
data/store.json       ข้อมูลรันไทม์ (สร้างอัตโนมัติ ห้ามลบตอนบอทรัน)
```

## แก้ปัญหาที่พบบ่อย

| อาการ | สาเหตุ / วิธีแก้ |
|---|---|
| กดปุ่มเปิดตั๋วแล้วขึ้น "สร้างห้องตั๋วไม่สำเร็จ" | `categoryId` ผิด หรือบอทไม่มีสิทธิ์ `Manage Channels` |
| ยืนยันแล้วไม่ได้ยศ | ยศบอทอยู่ต่ำกว่ายศที่จะแจก → ลากยศบอทขึ้นไปข้างบน |
| ไม่เห็น slash command | ยังไม่ได้รัน `npm run deploy` หรือใส่ `DISCORD_GUILD_ID` ผิด |
| transcript ว่างเปล่า | ยังไม่ได้เปิด **MESSAGE CONTENT INTENT** |
| `Used disallowed intents` ตอนเปิดบอท | ยังไม่ได้เปิด Privileged Intents ในหน้า Developer Portal |
