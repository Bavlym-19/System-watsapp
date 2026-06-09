const express = require('express');
const { makeWASocket, useMultiFileAuthState } = require('@whiskeysockets/baileys');
const pino = require('pino');
const QRCode = require('qrcode');
const axios = require('axios');

const app = express();
app.use(express.json());

let qrCodeData = ""; 
let sock; 
const N8N_WEBHOOK_URL = "https://bavlym19.app.n8n.cloud/webhook-test/b5fe50bf-53f0-4775-8385-77e0f9188bd7";

async function startWhatsApp() {
    // Render بيمسح البيانات لو السيرفر رستر، بس مفيش مشكلة هتمسح الـ QR أول مرة وهيفضل شغال
    const { state, saveCreds } = await useMultiFileAuthState('session_data');
    sock = makeWASocket({
        auth: state,
        logger: pino({ level: 'silent' }),
        printQRInTerminal: true 
    });

    sock.ev.on('creds.update', saveCreds);

    sock.ev.on('connection.update', async (update) => {
        const { connection, qr } = update;
        if (qr) {
            qrCodeData = await QRCode.toDataURL(qr);
            console.log('✨ [جاهز] الـ QR Code اتولد! افتح الرابط الأونلاين حالا وامسحه.');
        }
        if (connection === 'close') {
            startWhatsApp();
        } else if (connection === 'open') {
            qrCodeData = ""; 
            console.log('✅ مبروك! الواتساب اتصل بنجاح على السيرفر الأونلاين.');
        }
    });

    sock.ev.on('messages.upsert', async (m) => {
        if (m.type === 'notify') {
            for (const msg of m.messages) {
                if (!msg.key.fromMe && msg.message) {
                    const from = msg.key.remoteJid;
                    const text = msg.message.conversation || msg.message.extendedTextMessage?.text;

                    if (text) {
                        console.log(`📩 رسالة جديدة من [${from}]: ${text}`);
                        try {
                            await axios.post(N8N_WEBHOOK_URL, { from: from, message: text });
                            console.log('🚀 البيانات اتبعتت لـ n8n بنجاح!');
                        } catch (error) {
                            console.error('❌ فشل إرسال البيانات لـ n8n:', error.message);
                        }
                    }
                }
            }
        }
    });
}

// إرسال رسالة
app.post('/send-message', async (req, res) => {
    let { number, message } = req.body;
    if (!number || !message) {
        return res.status(400).json({ error: "ناقص الرقم أو نص الرسالة" });
    }
    try {
        const formattedNumber = number.includes('@') ? number : `${number.toString().replace(/[^0-9]/g, '')}@s.whatsapp.net`;
        await sock.sendMessage(formattedNumber, { text: message });
        res.json({ success: true, message: "تم الإرسال بنجاح من السيرفر الأونلاين" });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// 🔀 تحويل للبوت الثاني (لما نرفعه هنحط رابطه الأونلاين هنا بدل localhost)
app.post('/bot3001/send-message', async (req, res) => {
    try {
        const response = await axios.post('http://localhost:3001/send-message', req.body);
        res.json(response.data);
    } catch (error) {
        res.status(500).json({ error: "البوت الثاني مش شغال حالياً", details: error.message });
    }
});

// 🔀 تحويل للبوت الثالث (لما نرفعه هنحط رابطه الأونلاين هنا بدل localhost)
app.post('/bot3002/send-message', async (req, res) => {
    try {
        const response = await axios.post('http://localhost:3002/send-message', req.body);
        res.json(response.data);
    } catch (error) {
        res.status(500).json({ error: "البوت الثالث مش شغال حالياً", details: error.message });
    }
});

app.get('/', (req, res) => {
    if (qrCodeData) {
        res.send(`<div style="text-align: center; margin-top: 100px;"><h2>امسح الـ QR كود لتشغيل السيرفر الـ 24 ساعة</h2><img src="${qrCodeData}"/></div>`);
    } else {
        res.send('<h2 style="text-align: center; margin-top: 100px;">🔄 السيرفر الأونلاين جاهز ومتصل بالواتساب 24 ساعة!</h2>');
    }
});

// 🔥 تعديل البورت هنا عشان يقبل بورت موقع Render الأونلاين
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
    console.log(`🚀 السيرفر شغال أونلاين على بورت ${PORT}`);
    startWhatsApp();
});
