const express = require('express');
const { makeWASocket, useMultiFileAuthState } = require('@whiskeysockets/baileys');
const pino = require('pino');
const QRCode = require('qrcode');
const axios = require('axios'); 

const app = express();
app.use(express.json());

let qrCodeData = ""; 
const N8N_WEBHOOK_URL = "https://bavlym19.app.n8n.cloud/webhook-test/cb54a04f-6dd9-436b-aa9a-d350a9e35259";

async function startWhatsApp() {
    // تم تغيير اسم الفولدر لـ session_data1 عشان ما يتداخلش مع البوت الأول
    const { state, saveCreds } = await useMultiFileAuthState('session_data1');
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
            console.log('✨ [جاهز] الـ QR Code للبوت الثاني اتولد!');
        }
        if (connection === 'close') {
            startWhatsApp();
        } else if (connection === 'open') {
            qrCodeData = ""; 
            console.log('✅ مبروك! البوت الثاني اتصل بنجاح.');
        }
    });

    sock.ev.on('messages.upsert', async (m) => {
        if (m.type === 'notify') {
            for (const msg of m.messages) {
                if (!msg.key.fromMe && msg.message) {
                    const from = msg.key.remoteJid;
                    const text = msg.message.conversation || msg.message.extendedTextMessage?.text;

                    if (text) {
                        console.log(`📩 [البوت 2] رسالة جديدة من [${from}]: ${text}`);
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

// استقبال طلبات الإرسال للبوت الثاني
app.post('/send-message', async (req, res) => {
    let { number, message } = req.body;
    if (!number || !message) {
        return res.status(400).json({ error: "ناقص الرقم أو نص الرسالة" });
    }
    try {
        const formattedNumber = number.includes('@') ? number : `${number.toString().replace(/[^0-9]/g, '')}@s.whatsapp.net`;
        await sock.sendMessage(formattedNumber, { text: message });
        res.json({ success: true, message: "تم الإرسال بنجاح من البوت الثاني الأونلاين" });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.get('/', (req, res) => {
    if (qrCodeData) {
        res.send(`
            <div style="text-align: center; margin-top: 100px;">
                <h2>امسح الـ QR كود لتشغيل البوت الثاني</h2>
                <img src="${qrCodeData}" alt="WhatsApp QR Code" style="border: 2px solid #333; padding: 10px; border-radius: 10px;"/>
            </div>
        `);
    } else {
        res.send('<h2 style="text-align: center; margin-top: 100px;">🔄 البوت الثاني جاهز ومتصل بالفعل...</h2>');
    }
});

// 🔥 تعديل البورت هنا ديناميكي عشان السيرفر الأونلاين ما يعملش كراش
const PORT = process.env.PORT || 3001;
app.listen(PORT, () => {
    console.log(`🚀 السيرفر شغال على بورت ${PORT}`);
    startWhatsApp();
});
