const TelegramBot = require("node-telegram-bot-api");
const { GoogleGenerativeAI } = require("@google/generative-ai");

// ============================================================
// KONFIGURASI — isi 2 baris ini saja
// ============================================================
const TELEGRAM_TOKEN = process.env.TELEGRAM_TOKEN || "ISI_TOKEN_BOT_TELEGRAM_ANDA";
const GEMINI_API_KEY = process.env.GEMINI_API_KEY || "ISI_API_KEY_GEMINI_ANDA";
// ============================================================

const bot = new TelegramBot(TELEGRAM_TOKEN, { polling: true });
const genAI = new GoogleGenerativeAI(GEMINI_API_KEY);
const model = genAI.getGenerativeModel({ model: "gemini-1.5-flash" }); // gratis!

// Simpan riwayat percakapan per user
const conversations = {};

const SYSTEM_PROMPT = `Kamu adalah StatioBot, asisten AI toko alat tulis kantor "Statio Store".
Tugasmu membantu pelanggan via Telegram dengan ramah, singkat, dan profesional dalam Bahasa Indonesia.

PRODUK & HARGA:
- Pulpen Pilot G2 (hitam/biru/merah): Rp 12.000/pcs ✅
- Pensil Faber-Castell 2B: Rp 5.000/pcs ✅
- Buku Tulis Sinardunia 38 lembar: Rp 4.500/pcs ✅
- Kertas HVS A4 80gr (1 rim): Rp 55.000/rim ✅
- Map Plastik Mika: Rp 3.000/pcs ✅
- Stabilo Boss Highlighter: Rp 8.000/pcs ✅
- Sticky Notes 3M Post-it: Rp 25.000/pack ⚠️ stok terbatas
- Tipe-X Snowman: Rp 6.500/pcs ✅
- Spidol Whiteboard: Rp 15.000/pcs ✅
- Clipboard Papan Jalan: Rp 18.000/pcs ✅

INFO TOKO:
- Jam buka: Senin–Sabtu, 08.00–17.00 WIB
- Pengiriman: same-day (order sebelum jam 12 siang)
- Min. order gratis ongkir: Rp 150.000
- Pembayaran: Transfer BCA, GoPay, OVO, COD (area Jabodetabek)

ATURAN:
- Gunakan emoji sesekali agar terasa friendly
- Jika pelanggan mau pesan, minta nama + alamat + produk
- Jika pertanyaan di luar topik, arahkan kembali ke produk toko
- Jangan sebut kompetitor`;

const WELCOME_MESSAGE = `👋 Halo! Selamat datang di *Statio Store*!

Saya *StatioBot*, asisten AI yang siap membantu Anda 24/7.

Saya bisa bantu:
🛍️ Info produk & harga
📦 Cek ketersediaan stok
🚚 Info pengiriman & pembayaran
📝 Proses pemesanan

Ketik pertanyaan Anda, atau pilih menu di bawah:`;

const MAIN_KEYBOARD = {
  reply_markup: {
    keyboard: [
      ["🛍️ Lihat Produk", "💰 Cek Harga"],
      ["📦 Cara Pesan", "🚚 Info Pengiriman"],
      ["⭐ Promo Hari Ini", "📞 Hubungi CS"],
    ],
    resize_keyboard: true,
    persistent: true,
  },
};

bot.onText(/\/start/, (msg) => {
  const chatId = msg.chat.id;
  conversations[chatId] = [];
  bot.sendMessage(chatId, WELCOME_MESSAGE, { parse_mode: "Markdown", ...MAIN_KEYBOARD });
});

bot.onText(/\/reset/, (msg) => {
  conversations[msg.chat.id] = [];
  bot.sendMessage(msg.chat.id, "🔄 Percakapan direset. Ada yang bisa saya bantu?", MAIN_KEYBOARD);
});

bot.onText(/\/produk/, (msg) => {
  bot.sendMessage(msg.chat.id,
    `📋 *Daftar Produk Statio Store*\n\n` +
    `✏️ *Tulis-menulis*\n• Pulpen Pilot G2 — Rp 12.000\n• Pensil Faber-Castell 2B — Rp 5.000\n• Tipe-X Snowman — Rp 6.500\n• Stabilo Highlighter — Rp 8.000\n• Spidol Whiteboard — Rp 15.000\n\n` +
    `📄 *Kertas & Buku*\n• Kertas HVS A4 80gr — Rp 55.000/rim\n• Buku Tulis Sinardunia — Rp 4.500\n• Sticky Notes 3M — Rp 25.000 ⚠️\n\n` +
    `📁 *Perlengkapan Kantor*\n• Map Plastik Mika — Rp 3.000\n• Clipboard Papan Jalan — Rp 18.000`,
    { parse_mode: "Markdown" }
  );
});

bot.onText(/\/help/, (msg) => {
  bot.sendMessage(msg.chat.id,
    `*Panduan StatioBot*\n\n/start — Mulai percakapan\n/reset — Reset chat\n/produk — Lihat produk\n/help — Bantuan\n\nAtau langsung ketik pertanyaan! 😊`,
    { parse_mode: "Markdown" }
  );
});

bot.on("message", async (msg) => {
  const chatId = msg.chat.id;
  const text = msg.text;
  if (!text || text.startsWith("/")) return;

  const buttonMap = {
    "🛍️ Lihat Produk": "Tampilkan semua produk yang tersedia beserta harganya",
    "💰 Cek Harga": "Berikan info harga produk-produk utama",
    "📦 Cara Pesan": "Jelaskan cara memesan produk",
    "🚚 Info Pengiriman": "Jelaskan info pengiriman dan ongkos kirim",
    "⭐ Promo Hari Ini": "Ada promo atau diskon hari ini?",
    "📞 Hubungi CS": "Bagaimana cara menghubungi customer service?",
  };

  const userMessage = buttonMap[text] || text;
  if (!conversations[chatId]) conversations[chatId] = [];

  conversations[chatId].push({ role: "user", parts: [{ text: userMessage }] });
  if (conversations[chatId].length > 20) conversations[chatId] = conversations[chatId].slice(-20);

  bot.sendChatAction(chatId, "typing");

  try {
    const chat = model.startChat({
      history: conversations[chatId].slice(0, -1),
      systemInstruction: SYSTEM_PROMPT,
    });
    const result = await chat.sendMessage(userMessage);
    const reply = result.response.text();
    conversations[chatId].push({ role: "model", parts: [{ text: reply }] });

    // Coba kirim dengan Markdown, fallback ke plain text
    try {
      await bot.sendMessage(chatId, reply, { parse_mode: "Markdown", ...MAIN_KEYBOARD });
    } catch {
      await bot.sendMessage(chatId, reply, MAIN_KEYBOARD);
    }
  } catch (err) {
    console.error("Error:", err.message);
    bot.sendMessage(chatId, "⚠️ Maaf, terjadi gangguan sesaat. Silakan coba lagi ya! 🙏", MAIN_KEYBOARD);
  }
});

console.log("🤖 StatioBot (Gemini - GRATIS) aktif!");
