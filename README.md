# 💰 Check Slip By EasySlip

ระบบเติมเงินอัตโนมัติผ่านสลิปโอนเงิน โดยใช้ [EasySlip API](https://developer.easyslip.com) ในการตรวจสอบสลิป

![Version](https://img.shields.io/badge/version-2.0.0-blue)
![Node.js](https://img.shields.io/badge/Node.js-18+-green)
![License](https://img.shields.io/badge/license-MIT-yellow)

---

## 📋 Features

- ✅ **ตรวจสอบสลิปอัตโนมัติ** — อัพโหลดรูปสลิปและตรวจสอบผ่าน EasySlip API
- ✅ **ป้องกันสลิปซ้ำ** — ระบบเช็ค Transaction Reference ไม่ให้ใช้สลิปซ้ำ
- ✅ **ตรวจสอบผู้รับเงิน** — เช็ค 4 ตัวท้ายเลขบัญชี + ชื่อผู้รับ ป้องกันสลิปโอนไปบัญชีอื่น
- ✅ **ระบบยอดเงิน** — เติมเงินและดูยอดคงเหลือแยกตาม User ID
- ✅ **ประวัติการเติมเงิน** — ดูรายการย้อนหลังพร้อม Transaction Reference
- ✅ **UI สวยงาม** — Dark theme พร้อม Gradient effects, Responsive รองรับทุกหน้าจอ
- ✅ **Drag & Drop** — ลากไฟล์สลิปมาวางได้เลย

---

## 🖼️ Tech Stack

| เทคโนโลยี | รายละเอียด |
|-----------|-----------|
| **Backend** | Node.js + Express.js |
| **Frontend** | Vanilla HTML/CSS/JS |
| **API** | EasySlip API v1 |
| **File Upload** | Multer |
| **HTTP Client** | Axios |
| **Font** | Prompt (Google Fonts) |
| **Icons** | Font Awesome 6 |

---

## 📁 โครงสร้างโปรเจค

```
check-Slip-By-Easyslip/
├── server.js           # Express server + API endpoints
├── package.json        # Dependencies & scripts
├── .env                # Environment variables (API Key, ธนาคาร, etc.)
├── public/
│   ├── index.html      # หน้าเว็บหลัก
│   ├── app.js          # Frontend logic (upload, verify, display)
│   └── style.css       # Styling (Dark theme)
└── uploads/            # โฟลเดอร์เก็บสลิปชั่วคราว (ลบอัตโนมัติหลังตรวจสอบ)
```

---

## 🚀 การติดตั้ง

### 1. Clone Repository

```bash
git clone https://github.com/palakonk-commits/check-Slip-By-Easyslip.git
cd check-Slip-By-Easyslip
```

### 2. ติดตั้ง Dependencies

```bash
npm install
```

### 3. ตั้งค่า Environment Variables

คัดลอกไฟล์ `.env` และแก้ไขค่าต่างๆ:

```env
# ===========================
# EasySlip API Configuration
# ===========================
EASYSLIP_API_KEY=your_api_key_here
EASYSLIP_API_URL=https://developer.easyslip.com/api/v1

# ===========================
# Server Configuration
# ===========================
PORT=3000

# ===========================
# Bank Info (แสดงบนหน้าเว็บ)
# ===========================
SITE_NAME=MyTopUp
BANK_NAME=ธนาคารกสิกรไทย
BANK_ACCOUNT_NUMBER=000-0-00000-0
BANK_ACCOUNT_NAME=ชื่อบัญชีของคุณ

# ===========================
# ตรวจสอบผู้รับเงิน (ป้องกันสลิปโอนไปบัญชีอื่น)
# ===========================
RECEIVER_ACCOUNT_LAST4=1234,5678
RECEIVER_NAMES=ชื่อผู้รับ1,ชื่อผู้รับ2
```

### 4. สมัคร EasySlip API Key

1. ไปที่ [EasySlip Developer Portal](https://developer.easyslip.com)
2. สมัครสมาชิกและสร้าง Application
3. คัดลอก API Key มาใส่ในไฟล์ `.env`

### 5. เริ่มต้นใช้งาน

```bash
npm start
```

เปิดเบราว์เซอร์ไปที่ `http://localhost:3000`

---

## 🔌 API Endpoints

| Method | Endpoint | รายละเอียด |
|--------|----------|-----------|
| `GET` | `/api/bank-info` | ดึงข้อมูลธนาคารที่แสดงบนหน้าเว็บ |
| `GET` | `/api/balance?userId=xxx` | ดูยอดเงินคงเหลือของ User |
| `GET` | `/api/transactions?userId=xxx` | ดูประวัติการเติมเงินของ User |
| `POST` | `/api/verify-slip` | ตรวจสอบสลิปและเติมเงิน (multipart/form-data) |

### POST `/api/verify-slip`

**Request (form-data):**
| Field | Type | รายละเอียด |
|-------|------|-----------|
| `slip` | File | ไฟล์รูปสลิป (JPG, PNG, WEBP) |
| `userId` | String | User ID / เบอร์โทร |

**Response (สำเร็จ):**
```json
{
  "success": true,
  "message": "เติมเงินสำเร็จ!",
  "data": {
    "transRef": "REF1234567890",
    "amount": 100,
    "senderName": "นายสมชาย ใจดี",
    "receiverName": "นายสมหญิง รับเงิน",
    "transDate": "2025-01-01T12:00:00Z",
    "balance": 100
  }
}
```

---

## ⚙️ Environment Variables

| ตัวแปร | คำอธิบาย | ค่าเริ่มต้น |
|--------|---------|------------|
| `EASYSLIP_API_KEY` | API Key จาก EasySlip | - (จำเป็น) |
| `EASYSLIP_API_URL` | Base URL ของ EasySlip API | `https://developer.easyslip.com/api/v1` |
| `PORT` | พอร์ตที่ Server ทำงาน | `3000` |
| `SITE_NAME` | ชื่อเว็บไซต์ | `MyTopUp` |
| `BANK_NAME` | ชื่อธนาคาร (แสดงบนเว็บ) | `ธนาคารกสิกรไทย` |
| `BANK_ACCOUNT_NUMBER` | เลขบัญชี (แสดงบนเว็บ) | `000-0-00000-0` |
| `BANK_ACCOUNT_NAME` | ชื่อบัญชี (แสดงบนเว็บ) | `ชื่อบัญชี` |
| `RECEIVER_ACCOUNT_LAST4` | 4 ตัวท้ายเลขบัญชีผู้รับ (คั่นด้วย `,`) | - (ถ้าไม่ตั้ง = ไม่เช็ค) |
| `RECEIVER_NAMES` | ชื่อผู้รับเงิน (คั่นด้วย `,`) | - (ถ้าไม่ตั้ง = ไม่เช็ค) |

---

## 🔒 ระบบป้องกัน

1. **ป้องกันสลิปซ้ำ** — เก็บ `transRef` ไว้ใน memory ไม่ให้ใช้สลิปเดิมซ้ำ
2. **ตรวจสอบผู้รับเงิน** — เช็ค 4 ตัวท้ายเลขบัญชี + ชื่อผู้รับ ว่าตรงกับบัญชีของเราหรือไม่
3. **ลบไฟล์อัตโนมัติ** — สลิปที่อัพโหลดจะถูกลบหลังจากตรวจสอบเสร็จ
4. **Timeout** — กำหนด timeout 30 วินาทีสำหรับการเรียก EasySlip API

> ⚠️ **หมายเหตุ:** ข้อมูล transactions เก็บใน memory (In-memory) หากรีสตาร์ท server ข้อมูลจะหายไป หากต้องการใช้งานจริง ควรเชื่อมต่อกับ Database เช่น MongoDB, MySQL เป็นต้น

---

## 📝 วิธีใช้งาน

1. เปิดเว็บไซต์ที่ `http://localhost:3000`
2. กรอก **User ID** หรือ **เบอร์โทร** ที่ช่อง User ID
3. โอนเงินไปยังบัญชีที่แสดงบนหน้าเว็บ
4. ถ่ายรูปสลิปโอนเงิน
5. **อัพโหลดสลิป** — คลิกหรือลากไฟล์สลิปมาวาง
6. กด **"ตรวจสอบและเติมเงิน"**
7. ระบบจะตรวจสอบสลิปผ่าน EasySlip API และเติมเงินอัตโนมัติ
8. ดูยอดเงินคงเหลือและประวัติการเติมเงินได้ทันที

---

## 🛠️ Development

```bash
# รันแบบ Development
npm run dev

# รันแบบ Production
npm start
```

---

## 📄 License

MIT License — สามารถนำไปใช้และดัดแปลงได้อย่างอิสระ
