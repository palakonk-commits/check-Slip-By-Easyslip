// ===========================
// App.js - Frontend Logic
// ===========================

let selectedFile = null;

// ===========================
// Initialize
// ===========================
document.addEventListener('DOMContentLoaded', () => {
    loadBankInfo();
    loadBalance();
    loadTransactions();
    setupDragAndDrop();
    setupFileInput();

    // Auto-refresh when userId changes
    const userIdInput = document.getElementById('userId');
    let debounceTimer;
    userIdInput.addEventListener('input', () => {
        clearTimeout(debounceTimer);
        debounceTimer = setTimeout(() => {
            loadBalance();
            loadTransactions();
        }, 500);
    });
});

// ===========================
// Load Bank Info
// ===========================
async function loadBankInfo() {
    try {
        const res = await fetch('/api/bank-info');
        const data = await res.json();
        if (data.success) {
            document.getElementById('bankName').textContent = data.data.bankName;
            document.getElementById('bankAccount').textContent = data.data.accountNumber;
            document.getElementById('bankAccountName').textContent = data.data.accountName;
            document.getElementById('siteName').textContent = data.data.siteName;
            document.title = `💰 ${data.data.siteName} - ระบบเติมเงิน`;
        }
    } catch (err) {
        console.error('Error loading bank info:', err);
    }
}

// ===========================
// Load Balance
// ===========================
async function loadBalance() {
    try {
        const userId = getUserId();
        const res = await fetch(`/api/balance?userId=${encodeURIComponent(userId)}`);
        const data = await res.json();
        if (data.success) {
            document.getElementById('balanceAmount').textContent = formatMoney(data.data.balance);
        }
    } catch (err) {
        console.error('Error loading balance:', err);
    }
}

// ===========================
// Load Transactions
// ===========================
async function loadTransactions() {
    try {
        const userId = getUserId();
        const res = await fetch(`/api/transactions?userId=${encodeURIComponent(userId)}`);
        const data = await res.json();

        const list = document.getElementById('transactionsList');

        if (data.success && data.data.length > 0) {
            list.innerHTML = data.data.map(txn => `
                <div class="transaction-item">
                    <div class="txn-icon success">
                        <i class="fas fa-check"></i>
                    </div>
                    <div class="txn-info">
                        <div class="txn-name">${escapeHtml(txn.senderName)}</div>
                        <div class="txn-date">${formatDate(txn.verifiedAt)}</div>
                    </div>
                    <div class="txn-amount">
                        <div class="amount">+${formatMoney(txn.amount)} ฿</div>
                        <div class="ref">Ref: ${escapeHtml(txn.transRef).substring(0, 15)}</div>
                    </div>
                </div>
            `).join('');

            // Update stats
            document.getElementById('totalSuccess').textContent = data.data.length;
            const total = data.data.reduce((sum, t) => sum + t.amount, 0);
            document.getElementById('totalAmount').textContent = `฿${formatMoney(total)}`;
        } else {
            list.innerHTML = `
                <div class="empty-state">
                    <i class="fas fa-receipt"></i>
                    <p>ยังไม่มีประวัติการเติมเงิน</p>
                </div>
            `;
            document.getElementById('totalSuccess').textContent = '0';
            document.getElementById('totalAmount').textContent = '฿0';
        }
    } catch (err) {
        console.error('Error loading transactions:', err);
    }
}

// ===========================
// File Input & Drag/Drop
// ===========================
function setupFileInput() {
    const input = document.getElementById('slipInput');
    input.addEventListener('change', (e) => {
        if (e.target.files && e.target.files[0]) {
            handleFile(e.target.files[0]);
        }
    });
}

function setupDragAndDrop() {
    const area = document.getElementById('uploadArea');

    area.addEventListener('dragover', (e) => {
        e.preventDefault();
        area.classList.add('dragover');
    });

    area.addEventListener('dragleave', () => {
        area.classList.remove('dragover');
    });

    area.addEventListener('drop', (e) => {
        e.preventDefault();
        area.classList.remove('dragover');
        if (e.dataTransfer.files && e.dataTransfer.files[0]) {
            handleFile(e.dataTransfer.files[0]);
        }
    });
}

function handleFile(file) {
    // Validate
    const allowed = ['image/jpeg', 'image/png', 'image/jpg', 'image/webp'];
    if (!allowed.includes(file.type)) {
        showToast('อนุญาตเฉพาะไฟล์รูปภาพ (JPG, PNG, WEBP)', 'error');
        return;
    }

    if (file.size > 5 * 1024 * 1024) {
        showToast('ไฟล์มีขนาดใหญ่เกิน 5MB', 'error');
        return;
    }

    selectedFile = file;

    // Show preview
    const reader = new FileReader();
    reader.onload = (e) => {
        document.getElementById('previewImage').src = e.target.result;
        document.getElementById('uploadContent').style.display = 'none';
        document.getElementById('uploadPreview').style.display = 'block';
        document.getElementById('uploadArea').classList.add('has-image');
        document.getElementById('submitBtn').disabled = false;
    };
    reader.readAsDataURL(file);
}

function removeImage() {
    selectedFile = null;
    document.getElementById('slipInput').value = '';
    document.getElementById('previewImage').src = '';
    document.getElementById('uploadContent').style.display = 'block';
    document.getElementById('uploadPreview').style.display = 'none';
    document.getElementById('uploadArea').classList.remove('has-image');
    document.getElementById('submitBtn').disabled = true;
}

// ===========================
// Verify Slip
// ===========================
async function verifySlip() {
    if (!selectedFile) {
        showToast('กรุณาเลือกรูปสลิปก่อน', 'error');
        return;
    }

    const userId = getUserId();
    if (!userId) {
        showToast('กรุณากรอก User ID หรือเบอร์โทร', 'error');
        document.getElementById('userId').focus();
        return;
    }

    const submitBtn = document.getElementById('submitBtn');
    const btnText = submitBtn.querySelector('.btn-text');
    const btnLoading = submitBtn.querySelector('.btn-loading');

    // Loading state
    submitBtn.disabled = true;
    btnText.style.display = 'none';
    btnLoading.style.display = 'flex';

    try {
        const formData = new FormData();
        formData.append('slip', selectedFile);
        formData.append('userId', userId);

        const res = await fetch('/api/verify-slip', {
            method: 'POST',
            body: formData
        });

        const data = await res.json();
        showResult(data);

        if (data.success) {
            showToast(`เติมเงินสำเร็จ ${formatMoney(data.data.amount)} บาท! 🎉`, 'success');
            removeImage();
            loadBalance();
            loadTransactions();
        } else {
            showToast(data.message || 'ไม่สามารถตรวจสอบสลิปได้', 'error');
        }

    } catch (err) {
        console.error('Error:', err);
        showToast('เกิดข้อผิดพลาดในการเชื่อมต่อ', 'error');
        showResult({
            success: false,
            message: 'ไม่สามารถเชื่อมต่อกับระบบได้ กรุณาลองใหม่'
        });
    } finally {
        submitBtn.disabled = false;
        btnText.style.display = 'flex';
        btnLoading.style.display = 'none';
    }
}

// ===========================
// Show Result
// ===========================
function showResult(data) {
    const card = document.getElementById('resultCard');
    const icon = document.getElementById('resultIcon');
    const title = document.getElementById('resultTitle');
    const message = document.getElementById('resultMessage');
    const details = document.getElementById('resultDetails');

    card.style.display = 'block';
    card.className = `result-card ${data.success ? 'success' : 'error'}`;

    if (data.success) {
        icon.innerHTML = '<i class="fas fa-check-circle"></i>';
        title.textContent = '✅ เติมเงินสำเร็จ!';
        message.textContent = data.message;
        details.innerHTML = `
            <div class="detail-row">
                <span class="label">จำนวนเงิน</span>
                <span class="value amount">+${formatMoney(data.data.amount)} บาท</span>
            </div>
            <div class="detail-row">
                <span class="label">ผู้โอน</span>
                <span class="value">${escapeHtml(data.data.senderName)}</span>
            </div>
            <div class="detail-row">
                <span class="label">ผู้รับ</span>
                <span class="value">${escapeHtml(data.data.receiverName)}</span>
            </div>
            <div class="detail-row">
                <span class="label">อ้างอิง</span>
                <span class="value">${escapeHtml(data.data.transRef)}</span>
            </div>
            <div class="detail-row">
                <span class="label">วันที่</span>
                <span class="value">${formatDate(data.data.transDate)}</span>
            </div>
            <div class="detail-row">
                <span class="label">Transaction ID</span>
                <span class="value">${escapeHtml(data.data.id)}</span>
            </div>
        `;
    } else {
        icon.innerHTML = '<i class="fas fa-times-circle"></i>';
        title.textContent = '❌ ตรวจสอบไม่สำเร็จ';
        message.textContent = data.message;
        details.innerHTML = `
            <div class="detail-row">
                <span class="label">สาเหตุ</span>
                <span class="value">${escapeHtml(data.message)}</span>
            </div>
        `;
    }

    // Scroll to result
    card.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

// ===========================
// Utility Functions
// ===========================
function getUserId() {
    return document.getElementById('userId').value.trim() || '';
}

function formatMoney(amount) {
    return parseFloat(amount || 0).toLocaleString('th-TH', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    });
}

function formatDate(dateStr) {
    try {
        const d = new Date(dateStr);
        return d.toLocaleDateString('th-TH', {
            year: 'numeric',
            month: 'short',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit'
        });
    } catch {
        return dateStr || '-';
    }
}

function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text || '';
    return div.innerHTML;
}

function copyText(elementId) {
    const text = document.getElementById(elementId).textContent;
    navigator.clipboard.writeText(text).then(() => {
        showToast('คัดลอกเลขบัญชีแล้ว! 📋', 'info');
    }).catch(() => {
        // Fallback
        const ta = document.createElement('textarea');
        ta.value = text;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
        showToast('คัดลอกแล้ว! 📋', 'info');
    });
}

// ===========================
// Toast Notification
// ===========================
function showToast(message, type = 'info') {
    const container = document.getElementById('toastContainer');
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;

    const icons = {
        success: 'fas fa-check-circle',
        error: 'fas fa-exclamation-circle',
        info: 'fas fa-info-circle'
    };

    toast.innerHTML = `
        <i class="${icons[type] || icons.info}"></i>
        <span>${message}</span>
    `;

    container.appendChild(toast);

    // Auto remove
    setTimeout(() => {
        toast.style.animation = 'slideOut 0.3s ease-out forwards';
        setTimeout(() => toast.remove(), 300);
    }, 4000);
}
