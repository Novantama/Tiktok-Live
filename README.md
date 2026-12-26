<div align="center">
  <img src="./public/assets/textures/sultan_emblem.png" width="128" alt="Tahta Sultan 3D Crest" />
  <h1>👑 TAHTA SULTAN 3D — TikTok LIVE Interactive Game</h1>
  <p>
    Game interaktif <strong>King of the Hill 3D</strong> untuk TikTok LIVE vertikal (<code>1080×1920</code>) yang dirancang agar penonton berebut duduk di Singgasana Emas — <strong>tanpa TikFinity</strong>, dibangun dengan <strong>Three.js + Blender 5.3 GLB + Nano Banana + Direct TikTok LIVE Connector + ElevenLabs Smart TTS</strong>.
  </p>
</div>

---

## ✨ Fitur Utama
- **Tanpa TikFinity Desktop!** Server Node.js terhubung langsung ke siaran TikTok LIVE via `tiktok-live-connector` (`v2.6.0`), lengkap dengan mode **Stanby Otomatis** saat akun belum mulai LIVE.
- **Ringan & Mewah (Three.js + Blender 5.3 GLB + Nano Banana):**
  - Model 3D low-poly PBR (`.glb`) dibuat dengan script headless **Blender 5.3** (`blender/build_assets.py`): ziggurat obsidian-emas 3 tingkat dengan karpet beludru merah, tahta bersayap 7 tombak emas, mahkota melayang beranimasi, sunburst halo, dan 4 obor istana.
  - Tekstur luxury **Nano Banana** (`public/assets/textures/`): langit istana malam (`royal_sky_palace.png`), marmer obsidian berurat emas (`obsidian_marble.png`), ukiran emas 24K (`gold_filigree.png`), dan lambang mahkota Sultan (`sultan_emblem.png`).
  - Optimasi FPS tinggi untuk siaran live: `RoomEnvironment` IBL precomputed (tanpa shadow map berat), DPR cap `1.5`, contact shadow disc hemat GPU, dan **object pooling** untuk partikel serta hujan meteor.
- **Prestige & Sinematik Perebutan Tahta:**
  - Raja yang duduk di tahta tampil menghadap penonton memakai **Mahkota Emas**, **Jubah Beludru Merah**, dan **Tongkat Ruby** sambil melambai di bawah sorotan cahaya emas!
  - Kamera **Coronation Cinema** otomatis mendekat saat raja baru naik tahta.
  - Gelar otomatis meningkat sesuai lama berkuasa: `⚔️ PENAKLUK BARU` → `👑 RAJA BERTAHAN` → `🔥 PENGUASA EMAS` → `⚡ MAHARAJA ABADI`, disertai banner tantangan pada detik ke-30, 60, dan 120.
- **TTS ElevenLabs Smart Mode (`eleven_flash_v2_5`) + Fallback Gratis:**
  - Mode `smart` (**Hemat Cerdas**): pengumuman **Gift, Kudeta, dan Sultan** memakai **ElevenLabs**, komentar biasa pakai **TTS Indonesia Gratis** (dengan cooldown & cache SHA-256).
  - Otomatis fallback jika API key belum diisi atau kuota habis — suara siaran tidak pernah mati.

---

## ⚔️ Menu Interaksi & Gift
| Pemicu TikTok LIVE | Aksi di Dalam Game |
| :--- | :--- |
| 💬 **Komentar** | Munculkan karakter 3D & ikut memanjat bukit emas (+ chat bubble) |
| ❤️ **Like** | Boost kecepatan lari & percikan energi |
| ➕ **Follow** | Boost starter & nyala obor istana |
| 🌹 **Mawar** *(1–4 koin)* | 💣 **Bom Kudeta** — lempar bom 3D ke Tahta |
| 🫰 **Jari Hati / Kopi** *(5–29 koin)* | 🛡️ **Tameng Emas + Jetpack** — melesat ke puncak + 3 tameng |
| 🍩 **Donat** *(30–99 koin)* | ⚡ **Titan Petir Raksasa** — jadi raksasa emas, sikat lawan & rebut Tahta |
| 👑 **Mahkota / Corgi / Paus / Singa** *(100+ koin)* | ☄️ **Kiamat Meteor Sultan** — hujan meteor & koin emas, kudeta mutlak + kebal 20 detik |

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
   - *(Opsional)* Masukkan **API Key ElevenLabs** kamu di bagian **ElevenLabs TTS & Hemat Kuota** untuk suara Sultan dramatis.
3. Di **TikTok LIVE Studio**:
   - Klik **+ Tambah → Tautan**
   - Tempel: `http://localtest.me:3430/game.html?live=1`
   - Nyalakan **Resolusi khusus**: **`1080 × 1920`**
   - Pastikan **Aktifkan suara = ON**

---

## 🎨 Regenerasi Aset Blender 5.3 (Opsional)
Jika kamu ingin mengubah bentuk tahta, karakter, atau properti 3D:
```bash
blender --background --factory-startup --python blender/build_assets.py
```
Script akan memperbarui ketiga file `.glb` di `public/assets/models/`:
- `royal_arena.glb`
- `royal_character.glb`
- `gift_props.glb`

---

## 🧪 Pengujian
```bash
npm test
```

## 🔒 Keamanan File Konfigurasi
API key ElevenLabs dan konfigurasi akun disimpan **secara lokal** di `.tts-config.json` dan `.tiktok-config.json` (keduanya diabaikan oleh `.gitignore` dan tidak pernah dikirim ke GitHub atau dikembalikan mentah lewat API). Lihat `.env.example` untuk referensi variabel lingkungan.
