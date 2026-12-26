# Badword Filter 🚫🤬

<p align="center">
  <img src="https://img.shields.io/badge/node-%3E%3D14-green" />
  <img src="https://img.shields.io/badge/license-MIT-blue" />
  <img src="https://img.shields.io/badge/status-active-success" />
</p>

**Badword Filter** adalah library Node.js untuk mendeteksi kata kasar Bahasa Indonesia (dan kata kasar umum Bahasa Inggris) menggunakan **normalisasi teks berlapis**, **anti-penyamaran** (leetspeak, homoglyph, huruf berjarak, karakter tak terlihat), dan **pencocokan bertingkat (tiered matching)** tanpa fuzzy matching yang memicu false positive.

---

## ✨ Fitur
- Normalisasi Unicode (`NFKC` + hapus karakter tak terlihat + hapus combining marks + pemetaan homoglyph Cyrillic/small caps)
- Deteksi leetspeak aman (`b@c0t`, `k0nt0lmu`, `45u`) tanpa mengubah angka murni (`741`, nomor telepon, nominal)
- Deteksi kata berjarak dan pemisah simbol (`a n j i n g`, `a . n . j . i . n . g`, `halo,bego`, URL)
- Pencocokan bertingkat untuk meminimalkan false positive:
  - **Tier 1 Indonesia**: kata utuh + akhiran percakapan/verba aman (`-mu`, `-ku`, `-nya`, `-lah`, `-banget`, `-an`, `-in`, `-kan`)
  - **Tier 1 Inggris**: kata utuh tanpa imbuhan Indonesia
  - **Tier 2 Stems**: akar kata panjang yang spesifik dicocokkan di dalam kata berimbuhan/menempel (`menggoblokkan`, `dasarkontol`)
  - **Pola huruf ganda wajib**: menangkap `mmk`/`mmmmk`/`mmkmu` tanpa menandai `MK`
- Whitelist mendukung kata tunggal dan **frasa multi-kata** (`"anjing laut"`)
- Mendukung API class (`flag()`, `badwords()`, `censor()`, `analyze()`) maupun helper fungsi (`isToxic()`, `findToxicWords()`, `normalizeWord()`)

---

## 📦 Instalasi

```bash
npm install github:kavionn/badwords
```

Atau clone repositori:

```bash
git clone https://github.com/kavionn/badwords.git
cd badwords
```

---

## 🚀 Penggunaan

### Import & Inisialisasi (CommonJS)
```js
const Badwords = require('badwords');
const bw = new Badwords();
```

### Import & Inisialisasi (ESM)
```js
import Badwords from 'badwords';
const bw = new Badwords();
```

### Helper Fungsi Langsung
```js
const { isToxic, findToxicWords, normalizeWord } = require('badwords');

isToxic('kontrol kualitas sistem'); // false
isToxic('k0nt0lmu');                // true
findToxicWords('dasar a n j i n g'); // ['a n j i n g']
normalizeWord('B@c000t!');          // 'bacot'
```

### Kustomisasi Dictionary & Whitelist
```js
const bw = new Badwords({
  dictionary: ['anjing', 'bangsat', 'tolol'],
  whitelist: ['anjing laut', 'konyol'],
});

// Atau perluas kamus bawaan tanpa menggantinya:
const extended = new Badwords({
  extraWords: ['rahasia'],
  extraWhitelist: ['anjing hitam'],
});

// Opsi per-panggilan juga didukung:
bw.flag('kata rahasia ini', { extraWords: ['rahasia'] }); // true
bw.flag('anjing hitam lucu', { whitelist: ['anjing hitam'] }); // false
```

---

### `flag(text, options?)` / `isToxic(text, options?)`
```js
bw.flag('anjing tolol banget');
// true

bw.flag('ini anjing laut');
// false (frasa whitelist)

bw.flag('kontrol kualitas sistem');
// false (bebas false positive)

bw.flag('b@c0t banget');
// true (leetspeak terdeteksi)
```

### `censor(text, replacement?, options?)`
```js
bw.censor('anjing tolol banget');
// "*** *** banget"

bw.censor('dasar gblk', '[SENSOR]');
// "dasar [SENSOR]"

bw.censor('dasar a n j i n g banget');
// "dasar *** banget"
```

### `analyze(text, options?)`
```js
bw.analyze('anjing tolol banget');
```
```js
{
  text: 'anjing tolol banget',
  words: 3,
  badwords: ['anjing', 'tolol'],
  count: 2,
  censored: '*** *** banget',
  locations: [0, 1]
}
```

### `badwords(text, options?)` / `findToxicWords(text, options?)`
```js
bw.badwords('asu lo bangsat');
// ['asu', 'bangsat']
```

---

## 🧠 Cara Kerja

1. **Pra-normalisasi** — `NFKC`, hapus karakter zero-width/tak terlihat, `NFD` tanpa tanda diakritik, lowercase, dan petakan homoglyph Cyrillic/small caps ke ASCII.
2. **Tokenisasi & Whitelist frasa** — pisahkan token (termasuk dash seperti `—`) dan tandai posisi yang dilindungi frasa whitelist (mis. `"anjing laut"`).
3. **Ekstraksi kandidat** — periksa token utuh, sub-token URL, sub-token yang dipisah tanda baca (`halo,bego`), serta rangkaian huruf berjarak (`a n j i n g`).
4. **Normalisasi aman** — terapkan pemetaan leetspeak hanya pada token yang memiliki huruf ASCII (angka murni seperti `741` tidak dikonversi), lalu cek pola huruf ganda wajib sebelum kompresi huruf berulang.
5. **Pencocokan bertingkat** — cek whitelist kata → pola huruf ganda wajib → Tier 1 Indonesia (+ akhiran aman) → Tier 1 Inggris → Tier 2 stems.

---

## 🗂️ Manajemen Kamus

### `words.json`
```json
{
  "id": ["anjing", "bangsat", "kontol", "tolol"],
  "en": ["fuck", "bullshit"],
  "stems": ["anjing", "bangsat", "kontol"]
}
```

### `whitelist.json`
Mendukung kata tunggal dan frasa multi-kata:
```json
["anjing laut", "anything", "baik", "tapi", "konyol"]
```

---

## 🧪 Pengujian

```bash
npm test
```

---

## 📄 Lisensi
MIT License
