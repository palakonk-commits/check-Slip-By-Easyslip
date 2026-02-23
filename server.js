require('dotenv').config();
const express = require('express');
const multer = require('multer');
const axios = require('axios');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const FormData = require('form-data');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

const uploadDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadDir)) {
    fs.mkdirSync(uploadDir, { recursive: true });
}

const storage = multer.diskStorage({
    destination: (req, file, cb) => cb(null, uploadDir),
    filename: (req, file, cb) => {
        cb(null, `slip_${Date.now()}${path.extname(file.originalname)}`);
    }
});
const upload = multer({ storage });

// ===========================
// In-memory Database
// ===========================
// เก็บ transactions แยกตาม userId
let transactions = {}; // { userId: [ { transRef, amount, senderName, receiverName, transDate, verifiedAt, ... } ] }
let usedSlips = new Set(); // เก็บ transRef ที่ใช้แล้วทั้งหมด (กันสลิปซ้ำ)

// ===========================
// API: ข้อมูลธนาคาร
// ===========================
app.get('/api/bank-info', (req, res) => {
    res.json({
        success: true,
        data: {
            bankName: process.env.BANK_NAME || 'ธนาคารกสิกรไทย',
            accountNumber: process.env.BANK_ACCOUNT_NUMBER || '000-0-00000-0',
            accountName: process.env.BANK_ACCOUNT_NAME || 'ชื่อบัญชี',
            siteName: process.env.SITE_NAME || 'MyTopUp'
        }
    });
});

// ===========================
// API: ดูยอดเงิน
// ===========================
app.get('/api/balance', (req, res) => {
    const userId = req.query.userId || '';
    if (!userId) {
        return res.json({ success: true, data: { balance: 0 } });
    }

    const userTxns = transactions[userId] || [];
    const balance = userTxns.reduce((sum, t) => sum + t.amount, 0);
    res.json({ success: true, data: { balance } });
});

// ===========================
// API: ดูประวัติ
// ===========================
app.get('/api/transactions', (req, res) => {
    const userId = req.query.userId || '';
    if (!userId) {
        return res.json({ success: true, data: [] });
    }

    const userTxns = transactions[userId] || [];
    // เรียงจากใหม่ไปเก่า
    const sorted = [...userTxns].sort((a, b) => new Date(b.verifiedAt) - new Date(a.verifiedAt));
    res.json({ success: true, data: sorted });
});

// ===========================
// API: ตรวจสอบสลิปและเติมเงิน (EasySlip API)
// ===========================
app.post('/api/verify-slip', upload.single('slip'), async (req, res) => {
    const filePath = req.file ? req.file.path : null;
    const userId = req.body.userId || '';

    try {
        if (!filePath) {
            return res.status(400).json({ success: false, message: 'กรุณาอัพโหลดรูปสลิป' });
        }
        if (!userId) {
            return res.status(400).json({ success: false, message: 'กรุณากรอก User ID' });
        }

        // 1. ส่งรูปสลิปไป EasySlip API (Verify By Image)
        const apiKey = process.env.EASYSLIP_API_KEY;
        const baseUrl = process.env.EASYSLIP_API_URL || 'https://developer.easyslip.com/api/v1';
        const fullApiUrl = `${baseUrl}/verify`;

        console.log('🔗 EasySlip API URL:', fullApiUrl);

        // สร้าง FormData สำหรับส่งรูปภาพ
        const formData = new FormData();
        formData.append('file', fs.createReadStream(filePath));

        const response = await axios.post(fullApiUrl, formData, {
            headers: {
                'Authorization': `Bearer ${apiKey}`,
                ...formData.getHeaders()
            },
            timeout: 30000 // 30 วินาที timeout
        });

        console.log('📥 EasySlip Response:', JSON.stringify(response.data, null, 2));

        // ลบไฟล์สลิปหลังส่ง API แล้ว
        if (fs.existsSync(filePath)) fs.unlinkSync(filePath);

        // 2. จัดการผลลัพธ์จาก EasySlip
        const apiData = response.data;
        const apiStatus = apiData.status;

        console.log('🔍 API Status:', apiStatus);

        if (apiStatus === 200 && apiData.data) {
            const slip = apiData.data;

            // ดึงข้อมูลตามโครงสร้าง EasySlip API Response
            const transRef = slip.transRef || '';
            const amount = parseFloat(slip.amount?.amount || 0);
            const senderNameTh = slip.sender?.account?.name?.th || '';
            const senderNameEn = slip.sender?.account?.name?.en || '';
            const senderName = senderNameTh || senderNameEn || 'ไม่ทราบชื่อ';
            const receiverNameTh = slip.receiver?.account?.name?.th || '';
            const receiverNameEn = slip.receiver?.account?.name?.en || '';
            const receiverName = receiverNameTh || receiverNameEn || 'ไม่ทราบชื่อ';
            const transDate = slip.date || new Date().toISOString();
            const senderBank = slip.sender?.bank?.name || slip.sender?.bank?.short || '';
            const receiverBank = slip.receiver?.bank?.name || slip.receiver?.bank?.short || '';
            // เลขบัญชีผู้รับ (อาจเป็น bank account หรือ proxy/promptpay)
            const receiverAccount = slip.receiver?.account?.bank?.account || '';
            const receiverProxy = slip.receiver?.account?.proxy?.account || '';
            const senderAccount = slip.sender?.account?.bank?.account || '';

            if (!transRef) {
                return res.status(400).json({ success: false, message: 'ไม่พบเลขอ้างอิงในสลิป' });
            }

            if (amount <= 0) {
                return res.status(400).json({ success: false, message: 'จำนวนเงินไม่ถูกต้อง' });
            }

            // ===== เช็คสลิปซ้ำ (ฝั่งเราเอง) =====
            if (usedSlips.has(transRef)) {
                return res.json({ success: false, message: 'สลิปนี้ถูกใช้งานไปแล้ว ไม่สามารถใช้ซ้ำได้' });
            }

            // ===== เช็คผู้รับเงิน (ฝั่งเราเอง — เทียบ 4 ตัวท้าย) =====
            const allowedLast4 = (process.env.RECEIVER_ACCOUNT_LAST4 || '')
                .split(',').map(s => s.trim()).filter(Boolean);
            const allowedNames = (process.env.RECEIVER_NAMES || '')
                .split(',').map(s => s.trim().toUpperCase()).filter(Boolean);

            // ดึงตัวเลขจากเลขบัญชีที่ API ส่งกลับมา (เอาเฉพาะตัวเลข)
            const recAccDigits = receiverAccount.replace(/[^0-9]/g, '');
            const recProxyDigits = receiverProxy.replace(/[^0-9]/g, '');

            // เช็ค 4 ตัวท้ายของเลขบัญชี หรือ proxy (PromptPay)
            let accountMatched = false;
            if (allowedLast4.length > 0) {
                const last4Acc = recAccDigits.slice(-4);
                const last4Proxy = recProxyDigits.slice(-4);
                accountMatched = allowedLast4.some(l4 =>
                    (last4Acc && last4Acc === l4) || (last4Proxy && last4Proxy === l4)
                );
            } else {
                // ถ้าไม่ได้ตั้งค่า ให้ผ่านเลย
                accountMatched = true;
            }

            // เช็คชื่อผู้รับ (contains แบบไม่สน case)
            let nameMatched = false;
            if (allowedNames.length > 0) {
                const recNameUpper = receiverName.toUpperCase();
                nameMatched = allowedNames.some(name => recNameUpper.includes(name));
            } else {
                nameMatched = true;
            }

            console.log(`🔎 ตรวจผู้รับ: account=${receiverAccount} proxy=${receiverProxy} | last4Match=${accountMatched} | name="${receiverName}" nameMatch=${nameMatched}`);

            if (!accountMatched || !nameMatched) {
                console.log('⚠️ ผู้รับไม่ตรง! ปฏิเสธ');
                return res.json({
                    success: false,
                    message: 'สลิปนี้ไม่ได้โอนเข้าบัญชีของเรา กรุณาโอนเงินไปยังบัญชีที่แสดงบนหน้าเว็บ'
                });
            }

            // บันทึก transaction
            const transaction = {
                id: `TXN-${Date.now()}`,
                transRef,
                amount,
                senderName,
                receiverName,
                senderBank,
                receiverBank,
                senderAccount,
                receiverAccount,
                transDate,
                verifiedAt: new Date().toISOString(),
                status: 'success'
            };

            // เพิ่มเข้า transactions ของ user
            if (!transactions[userId]) {
                transactions[userId] = [];
            }
            transactions[userId].push(transaction);
            usedSlips.add(transRef);

            console.log(`✅ เติมเงินสำเร็จ: User=${userId}, Amount=${amount}, Ref=${transRef}`);

            return res.json({
                success: true,
                message: `เติมเงินสำเร็จ ${amount.toLocaleString('th-TH', { minimumFractionDigits: 2 })} บาท`,
                data: transaction
            });
        } else {
            // API ตอบกลับแต่ไม่สำเร็จ
            const errorMsg = apiData.message || 'ไม่สามารถตรวจสอบสลิปได้';
            console.error('❌ EasySlip Error:', errorMsg);
            return res.status(400).json({ success: false, message: errorMsg });
        }

    } catch (error) {
        // ลบไฟล์สลิปเมื่อเกิดข้อผิดพลาด
        if (filePath && fs.existsSync(filePath)) fs.unlinkSync(filePath);

        console.error('❌ Error Detail:', {
            message: error.message,
            responseData: error.response?.data,
            responseStatus: error.response?.status
        });

        // จัดการ error ตามประเภท
        if (error.response) {
            const status = error.response.status;
            const apiError = error.response.data;
            let message = 'ติดต่อ API ไม่สำเร็จ';

            if (status === 400) {
                const errMsg = apiError?.message || '';
                if (errMsg === 'invalid_image') {
                    message = 'ไฟล์รูปภาพไม่ถูกต้อง กรุณาอัพโหลดรูปสลิปใหม่';
                } else if (errMsg === 'invalid_payload') {
                    message = 'ไม่พบ QR Code ในรูปภาพ กรุณาถ่ายรูปให้ชัดและเห็น QR Code ครบ';
                } else if (errMsg === 'duplicate_slip') {
                    message = 'สลิปนี้ถูกใช้งานไปแล้ว ไม่สามารถใช้ซ้ำได้';
                } else if (errMsg === 'image_size_too_large') {
                    message = 'ขนาดรูปภาพใหญ่เกินไป กรุณาลดขนาดรูปแล้วลองใหม่';
                } else {
                    message = errMsg || 'ข้อมูลที่ส่งไม่ถูกต้อง';
                }
            } else if (status === 401) {
                message = 'API Key ไม่ถูกต้อง กรุณาตรวจสอบ EASYSLIP_API_KEY';
            } else if (status === 403) {
                const errMsg = apiError?.message || '';
                if (errMsg === 'quota_exceeded') {
                    message = 'โควต้าการใช้งาน API หมด กรุณาเติมโควต้า EasySlip';
                } else if (errMsg === 'application_expired') {
                    message = 'แอปพลิเคชัน EasySlip หมดอายุ กรุณาต่ออายุ';
                } else if (errMsg === 'application_deactivated') {
                    message = 'แอปพลิเคชัน EasySlip ถูกปิดใช้งาน';
                } else if (errMsg === 'account_not_verified') {
                    message = 'บัญชี EasySlip ยังไม่ได้ยืนยัน KYC';
                } else {
                    message = 'ไม่มีสิทธิ์เข้าถึง API กรุณาตรวจสอบสิทธิ์';
                }
            } else if (status === 404) {
                const errMsg = apiError?.message || '';
                if (errMsg === 'slip_not_found') {
                    message = 'ไม่พบข้อมูลสลิป สลิปอาจไม่ถูกต้องหรือเป็นสลิปปลอม';
                } else if (errMsg === 'qrcode_not_found') {
                    message = 'ไม่พบ QR Code ในรูปภาพ กรุณาถ่ายรูปให้ชัดและเห็น QR Code ครบ';
                } else {
                    message = 'ไม่พบข้อมูลสลิป หรือ QR Code ไม่ถูกต้อง';
                }
            } else if (status === 500) {
                message = 'เซิร์ฟเวอร์ EasySlip มีปัญหา กรุณาลองใหม่ภายหลัง';
            } else if (apiError?.message) {
                message = apiError.message;
            }

            return res.status(status >= 500 ? 502 : status).json({ success: false, message });
        } else if (error.code === 'ECONNABORTED') {
            return res.status(408).json({ success: false, message: 'หมดเวลาเชื่อมต่อ API กรุณาลองใหม่' });
        } else {
            return res.status(500).json({
                success: false,
                message: error.message || 'เกิดข้อผิดพลาดภายในระบบ'
            });
        }
    }
});

// ===========================
// Start Server
// ===========================
app.listen(PORT, () => {
    console.log(`✅ Server is running on http://localhost:${PORT}`);
    console.log(`🔗 EasySlip API URL: ${process.env.EASYSLIP_API_URL || 'https://developer.easyslip.com/api/v1'}/verify`);
    console.log(`🔑 API Key: ${process.env.EASYSLIP_API_KEY ? '✓ ตั้งค่าแล้ว' : '✗ ยังไม่ได้ตั้งค่า!'}`);
});