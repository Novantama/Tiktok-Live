<div align="center">
  <img src="./public/assets/textures/garuda_surya_crest.png" width="136" alt="Singgasana Nusantara 3D Crest" />
  <h1>👑 SINGGASANA NUSANTARA 3D v2 — Edisi Perang Sultan</h1>
  <p>
    Game interaktif <strong>King of the Hill 3D</strong> bertema <strong>Kerajaan Nusantara Agung</strong> untuk TikTok LIVE vertikal (<code>1080×1920</code>) — <strong>tanpa TikFinity</strong>, dibangun dengan <strong>Three.js + Blender 5.3 GLB + Nano Banana + Direct TikTok LIVE Connector + ElevenLabs Smart TTS + Gamelan Pelog</strong>.
  </p>
</div>

---

## 🔥 Fitur Baru v2.1 — Clean Broadcast HUD & Pre-LIVE Simulator
- **Clean Broadcast HUD (Ramah Safe-Zone TikTok LIVE):**
  - Top safe-zone otomatis saat `?live=1` supaya tidak tertutup profil host, jumlah penonton, dan tombol tutup bawaan TikTok.
  - **Auto-Rotating Ticker:** *Top 3 Ronde* dan *Prasasti Agung* berbagi 1 baris ramping bergantian otomatis tiap 6,5 detik.
  - **Sabda Maharaja Kontekstual:** Muncul sebagai floating pill saat Maharaja berkomentar lalu memudar otomatis setelah 9 detik.
  - **Vertical Gift Dock Ramping (tepi kanan ~22%):** 5 tombol pusaka vertikal lengkap dengan ikon baru `icon_pusaka_petir.png` & `icon_pusaka_meteor.png`.
  - **Overlay Cek Safe-Zone TikTok:** Buka `http://localtest.me:3430/game.html?live=1&safezone=1` atau klik **📐 Cek Safe-Zone TikTok** di drawer Host.
- **Simulasi LIVE Penuh (Pre-LIVE Simulator):** Klik **🎬 Simulasi LIVE Penuh** di `/panel.html` atau drawer Host untuk mensimulasikan room ramai berkelanjutan (komen, follow, duel, kudeta, dan semua tier gift) sebelum siaran beneran!

## 🔥 Fitur v2 — Edisi Perang Sultan
- **Prasasti Agung (Hall of Fame Sesi Lokal):** Mencatat & menampilkan *Sultan Tertinggi* (`topSpender`), *Reign Terlama* (`longestReign`), dan *Penakluk Terbanyak* (`topSlayer`) secara real-time di HUD dan panel host (tersimpan lokal di `.hall-of-fame.json`, diabaikan Git).
- **7-Tier Gelar Kebangsawanan:** `🗡️ SENOPATI MUDA` → `🛡️ TUMENGGUNG SAKTI` → `👑 ADIPATI PENGUASA` → `🔥 SRI MAHARAJA` → `🐉 PRABU NAGA SURYA` → `⚡ PRABU CAKRAWARTIN` → `🌟 DEWA MAHARAJA ABADI` (naik berdasarkan lama bertahta atau total koin).
- **Tier 5 Mythic — Gerhana Cakrawartin (500+ koin / Singa / Galaxy / Universe / Istana):** Animasi spekta layar penuh, bingkai sayap Garuda Mythic, banner gulungan penobatan, ledakan cahaya *Wahyu Keraton* 3D (`wahyu_flare_vfx.png`), dan lantai **Mandala Surya** berputar (`aura_mandala_surya.png`).
- **Duel Perang Sultan (Tug-of-War):** Bentrokan gift antara Maharaja dan Penantang tampil dalam bar kekuatan *Tug-of-War* dengan emblem Keris bersilang (`badge_bounty_keris.png`).
- **Dendam Kesumat (Revenge Coup +250 Poin), Combo Multiplier (`x2`–`x5`), & Sabda Maharaja:** Mantan raja yang membalas kudeta mendapat bonus +250 poin; komentar dari Maharaja otomatis tayang di ticker *Sabda Maharaja*.
- **Kontrol Host Perang Ego (`panel.html` & Drawer `🛠️ Host & Tes`):** Tombol **Perang Cepat 2x**, **Sayembara 2x (Bounty Rush)**, **3 Preset Provokasi TTS**, dan **Demo Perang Sultan 1-Klik**.

---

## ✨ Fitur Inti
- **Tanpa TikFinity Desktop!** Koneksi langsung ke TikTok LIVE via `tiktok-live-connector` (`v2.6.0`), lengkap dengan mode **Stanby Otomatis** saat akun belum mulai LIVE.
- **Kearifan Lokal Nusantara Agung (Ringan 60 FPS):**
  - **Blender 5.3 GLB (`blender/build_assets.py`):** Punden berundak candi 3 tingkat andesit & terakota, **Gapura Candi Bentar**, **Singgasana Garuda & Surya Majapahit 8 Penjuru**, **Songsong Payung Agung**, **Umbul-Umbul**, **Mahkota Jamang**, dan **4 Anglo Api Suci**.
  - **Prajurit & Maharaja:** Prajurit ber-**Udeng**, otomatis memakai **Mahkota Jamang**, **Jubah Batik Parang**, dan **Keris Pusaka Luk-5** saat naik tahta.
  - **Aset Visual UI & VFX Baru (`public/assets/ui/` & `public/assets/textures/`):** `frame_maharaja_gold.png`, `frame_mythic_cakrawartin.png`, `badge_bounty_keris.png`, `banner_coronation_scroll.png`, `aura_mandala_surya.png`, dan `wahyu_flare_vfx.png`.
- **Audio Pack ElevenLabs (3 BGM + 14 SFX + 40 Template Suara Multi-Karakter) — 0 Kredit Saat LIVE:**
  - **3 BGM Loop Dinamis (`public/assets/audio/bgm/`):** `bgm_keraton_chill.mp3`, `bgm_perang_sultan.mp3`, `bgm_gerhana_mythic.mp3` (otomatis berganti sesuai suasana & auto-ducking saat announcer berbicara).
  - **14 SFX Sinematik (`public/assets/audio/sfx/`):** Gong Agung, Fanfare Penobatan, Meriam Cetbang, Perisai Mandala, Perisai Retak, Petir Gatotkaca, Wahyu Meteor, Gerhana Cakrawartin, Kudeta Dendam, Duel Clash, Koin Gobog, Prajurit Spawn, Api Suci Follow, & Genderang Perang (fallback ke Gamelan Pelog sintetis).
  - **40 Template Suara Multi-Karakter (`public/assets/audio/voice/`):** 5 karakter suara (*Dalang Agung, Panglima Perang, Juru Hype, Ratu Srikandi, Dayang Usil*) di 8 kategori (`opening`, `provoke`, `coup`, `gift`, `duel`, `mode`, `fun`, `closing`) siap diputar 1-klik lewat **Soundboard** di `panel.html`.
- **TTS ElevenLabs Smart Mode (`eleven_flash_v2_5`):**
  - Mode `smart` (**Hemat Cerdas**): pengumuman dinamis Gift/Kudeta/Wahyu pakai **ElevenLabs**, komentar biasa pakai **TTS Indonesia Gratis** + cache & auto-fallback.

---

## ⚔️ Menu Pusaka & Gift
| Pemicu TikTok LIVE | Aksi di Dalam Game |
| :--- | :--- |
| 💬 **Komen** | **Serbu Candi** — Prajurit ber-Udeng masuk lewat Candi Bentar (+ Sabda Maharaja bila Raja) |
| ❤️ **Like** | **Ajian Langkah Angin** — Boost kecepatan lari menaiki tangga |
| ➕ **Follow** | **Api Suci Candi Menyala** + boost starter |
| 🌹 **Mawar** *(1–4 koin)* | 💣 **Meriam Cetbang** — Bola api meriam kuno Majapahit ke Singgasana |
| 🫰 **Jari Hati / Kopi** *(5–29 koin)* | 🛡️ **Perisai Mandala Surya** — Lompatan sakti + 3 lapis perisai emas |
| 🍩 **Donat** *(30–99 koin)* | ⚡ **Ajian Raksasa Gatotkaca** — Membesar berlapis emas, sikat lawan & rebut Tahta |
| 👑 **Sultan** *(100–499 koin)* | ☄️ **Wahyu Meteor & Gobog Emas** — Hujan meteor & koin Gobog, kudeta mutlak + 5 perisai + kebal 20 dtk |
| 🌟 **Mythic** *(500+ koin / Singa / Galaxy / Universe / Istana)* | 🌑 **Gerhana Cakrawartin** — Ledakan Wahyu Keraton, bingkai Mythic Garuda, & kekuatan duel maksimal |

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
   - Klik **⚔️ Demo Perang Sultan** untuk mencoba simulasi duel, revenge coup, dan Gerhana Cakrawartin!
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
API key ElevenLabs, konfigurasi akun, dan data sesi disimpan **secara lokal** di `.tts-config.json`, `.tiktok-config.json`, dan `.hall-of-fame.json` (semuanya diabaikan oleh `.gitignore` dan tidak pernah diunggah ke GitHub). Lihat `.env.example` untuk referensi variabel lingkungan.
