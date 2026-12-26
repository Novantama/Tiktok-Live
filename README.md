<div align="center">
  <img src="./public/assets/textures/garuda_surya_crest.png" width="136" alt="Singgasana Nusantara 3D Crest" />
  <h1>👑 SINGGASANA NUSANTARA 3D — TikTok LIVE Interactive Game</h1>
  <p>
    Game interaktif <strong>King of the Hill 3D</strong> bertema <strong>Kerajaan Nusantara Agung</strong> untuk TikTok LIVE vertikal (<code>1080×1920</code>) — <strong>tanpa TikFinity</strong>, dibangun dengan <strong>Three.js + Blender 5.3 GLB + Nano Banana + Direct TikTok LIVE Connector + ElevenLabs Smart TTS + Gamelan Pelog</strong>.
  </p>
</div>

---

## ✨ Fitur Utama
- **Tanpa TikFinity Desktop!** Server Node.js terhubung langsung ke siaran TikTok LIVE via `tiktok-live-connector` (`v2.6.0`), lengkap dengan mode **Stanby Otomatis** saat akun belum mulai LIVE.
- **Kearifan Lokal Nusantara Agung (Ringan 60 FPS):**
  - **Blender 5.3 GLB (`blender/build_assets.py`):** Punden berundak candi 3 tingkat batu andesit & bata merah terakota, sepasang **Gapura Candi Bentar**, **Singgasana Garuda & Surya Majapahit 8 Penjuru** berputar, sepasang **Songsong Payung Agung 3 Tingkat**, **Umbul-Umbul**, **Mahkota Jamang Kencana**, dan **4 Anglo Api Suci**.
  - **Prajurit & Maharaja:** Penantang chibi memakai **Udeng / Iket Kepala**. Saat duduk di Singgasana, otomatis memakai **Mahkota Jamang**, **Jubah Batik Parang Kencana**, dan mengangkat **Keris Pusaka Luk-5**!
  - **Tekstur Nano Banana (`public/assets/textures/`):** Langit malam Nusantara berlatar gunung kembar & sinar *Wahyu Keraton* (`nusantara_sky.png`), batu andesit candi ukir emas (`candi_andesite.png`), ukiran emas **Batik Parang** (`batik_parang_gold.png`), serta lambang **Garuda & Surya Majapahit** (`garuda_surya_crest.png`).
  - **Optimasi Broadcast:** `RoomEnvironment` IBL precomputed (tanpa shadow map berat), DPR cap `1.5`, contact shadow disc hemat GPU, dan **object pooling** untuk partikel serta hujan meteor/Gobog.
- **Audio Gamelan Pelog & Gong Agung + TTS ElevenLabs Smart Mode:**
  - Efek suara sintetis tangga nada **Pentatonik Pelog** & dentuman **Gong Agung** (tanpa file audio tambahan).
  - **Sabda Kerajaan Hype** dengan mode `smart` (**Hemat Cerdas**): pengumuman Gift/Kudeta/Wahyu pakai **ElevenLabs (`eleven_flash_v2_5`)**, komentar biasa pakai **TTS Indonesia Gratis** + cache SHA-256 & auto-fallback.
- **Gelar Kebangsawanan Bertingkat (Pemicu Gengsi):**
  - `🗡️ SENOPATI MUDA` → `👑 ADIPATI PENGUASA` → `🔥 SRI MAHARAJA` → `⚡ PRABU CAKRAWARTIN` (+ banner tantangan otomatis di detik 30, 60, dan 120).

---

## ⚔️ Menu Pusaka & Gift
| Pemicu TikTok LIVE | Aksi di Dalam Game |
| :--- | :--- |
| 💬 **Komen** | **Serbu Candi** — Prajurit ber-Udeng masuk lewat Candi Bentar (+ chat bubble) |
| ❤️ **Like** | **Ajian Langkah Angin** — Boost kecepatan lari menaiki tangga |
| ➕ **Follow** | **Api Suci Candi Menyala** + boost starter |
| 🌹 **Mawar** *(1–4 koin)* | 💣 **Meriam Cetbang** — Tembakkan bola api meriam kuno Majapahit ke Singgasana |
| 🫰 **Jari Hati / Kopi** *(5–29 koin)* | 🛡️ **Perisai Mandala Surya** — Lompatan sakti + 3 lapis perisai emas |
| 🍩 **Donat** *(30–99 koin)* | ⚡ **Ajian Raksasa Gatotkaca** — Membesar berlapis emas, sikat lawan & rebut Tahta |
| 👑 **Sultan** *(100+ koin)* | ☄️ **Wahyu Meteor & Gobog Emas** — Hujan meteor lahar & koin Gobog kuno, kudeta mutlak + 5 perisai + kebal 20 detik |

*(Game hiburan interaktif — tidak menjanjikan hadiah uang atau barang fisik kepada penonton.)*

---

## 🚀 Cara Menjalankan (2 Langkah)
**Prasyarat:** [Node.js](https://nodejs.org/) v22+ (disarankan LTS/terbaru).

1. Jalankan **`mulai.bat`** (Windows) atau:
   ```bash
   npm install
   npm start
   ```
2. Buka **`http://localtest.me:3430/panel.html`** di Chrome:
   - Masukkan **`@username`** TikTok kamu → klik **Hubungkan ke TikTok LIVE**.
   - *(Opsional)* Masukkan **API Key ElevenLabs** kamu di bagian **ElevenLabs TTS & Hemat Kuota**.
3. Di **TikTok LIVE Studio**:
   - Klik **+ Tambah → Tautan**
   - Tempel: `http://localtest.me:3430/game.html?live=1`
   - Nyalakan **Resolusi khusus**: **`1080 × 1920`**
   - Pastikan **Aktifkan suara = ON**

---

## 🎨 Regenerasi Aset Blender 5.3 (Opsional)
```bash
blender --background --factory-startup --python blender/build_assets.py
```

## 🧪 Pengujian
```bash
npm test
```

## 🔒 Keamanan File Konfigurasi
API key ElevenLabs dan konfigurasi akun disimpan **secara lokal** di `.tts-config.json` dan `.tiktok-config.json` (keduanya diabaikan oleh `.gitignore` dan tidak pernah diunggah ke GitHub). Lihat `.env.example` untuk referensi variabel lingkungan.
