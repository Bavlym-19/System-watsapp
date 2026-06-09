const express = require('express');
const { makeWASocket, useMultiFileAuthState } = require('@whiskeysockets/baileys');
const pino = require('pino');
const QRCode = require('qrcode');
const axios = require('axios'); 

const app = express();
app.use(express.json());

let qrCodeData = ""; 
// 🔥 تم وضع رابط الـ Webhook الجديد بتاعك هنا بالظبط وبشكل صحيح
const N8N_WEBHOOK_URL = "https://bavlym19.app.n8n.cloud/webhook-test/d6b1de10-27f4-41ca-9764-b015eed12bb9";

async function startWhatsApp() {
    // 📁 فولدر منفصل للبوت الثالث عشان البيانات ما تتدخلش
    const { state, saveCreds } = await useMultiFileAuthState('session_data2');
    const sock = makeWASocket({
        auth: state,
        logger: pino({ level: 'silent' }),
        printQRInTerminal: true 
    });

    sock.ev.on('creds.update', saveCreds);

    sock.ev.on('connection.update', async (update) => {
        const { connection, qr } = update;
        if (qr) {
            qrCodeData = await QRCode.toDataURL(qr);
            console.log('✨ [جاهز] الـ QR Code للبوت الثالث اتولد!');
        }
        if (connection === 'close') {
            startWhatsApp();
        } else if (connection === 'open') {
            qrCodeData = ""; 
            console.log('✅ مبروك! البوت الثالث اتصل بنجاح.');
        }
    });

    sock.ev.on('messages.upsert', async (m) => {
        if (m.type === 'notify') {
            for (const msg of m.messages) {
                if (!msg.key.fromMe && msg.message) {
                    const from = msg.key.remoteJid;
                    const text = msg.message.conversation || msg.message.extendedTextMessage?.text;

                    if (text) {
                        console.log(`📩 [البوت 3] رسالة جديدة من [${from}]: ${text}`);
                        try {
                            await axios.post(N8N_WEBHOOK_URL, {
                                from: from,
                                message: text
                            });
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

// استقبال طلبات الإرسال للبوت الثالث
app.post('/send-message', async (req, res) => {
    let { number, message } = req.body;
    if (!number || !message) {
        return res.status(400).json({ error: "ناقص الرقم أو نص الرسالة" });
    }
    try {
        const formattedNumber = number.includes('@') ? number : `${number.toString().replace(/[^0-9]/g, '')}@s.whatsapp.net`;
        await sock.sendMessage(formattedNumber, { text: message });
        res.json({ success: true, message: "تم الإرسال بنجاح من البوت الثالث الأونلاين" });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.get('/', (req, res) => {
    if (qrCodeData) {
        res.send(`
            <div style="text-align: center; margin-top: 100px;">
                <h2>امسح الـ QR كود لتشغيل البوت الثالث</h2>
                <img src="${qrCodeData}" alt="WhatsApp QR Code" style="border: 2px solid #333; padding: 10px; border-radius: 10px;"/>
            </div>
        `);
    } else {
        res.send('<h2 style="text-align: center; margin-top: 100px;">🔄 البوت الثالث جاهز ومتصل بالفعل...</h2>');
    }
});

// 🔥 البورت الديناميكي عشان سيرفر Render يقبله وميعملش كراش
const PORT = process.env.PORT || 3002;
app.listen(PORT, () => {
    console.log(`🚀 السيرفر شغال على بورت ${PORT}`);
    startWhatsApp();
});
