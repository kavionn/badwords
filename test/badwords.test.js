'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const Badwords = require('../index.js');

test('tidak memicu false positive pada kata dan kalimat normal', () => {
  const bw = new Badwords();
  const safeSamples = [
    'kacang goreng enak banget',
    'kontrol kualitas sistem',
    'bangsa Indonesia merdeka',
    'kamping di puncak akhir pekan',
    'lewat jalan tol biar cepat',
    'revisi tugas akhir TA besok',
    'TA! jangan lupa kumpul',
    'liburan ke pantai selatan',
    'silakan masuk ke ruangan',
    'soal ujiannya cukup sulit',
    'hati-hati memegang silet tajam',
    'beri tanda titik di akhir kalimat',
    'anjing laut itu sangat lucu',
    'spesies—anjing laut hidup di perairan dingin',
    'putusan MK dan jadwal MK semester ini',
    'menjelang liburan, kampung halaman ramai',
    'kapang pada fermentasi tempe',
    'burung kuntul terbang di sawah',
    'jemput bola untuk investasi',
    'suara sirene memekik keras',
    'menjadi volonter di acara sosial',
    'hakim bertindak sebagai pelerai sengketa',
    'peringatan hari pantekosta',
    'rapat panlok ospek kampus',
    'kocok arisan bulan ini',
    'teteh sudah sampai rumah, tetep semangat',
    'teman saya bernama Colin dan Dicki',
    'mahasiswa S1 dan tim T1 bertanding',
    'asuransi kesehatan dan asumsi dasar',
    'perjalanan ke Taiwan naik pesawat',
    'classic assistant document analysis',
    '08123456789 741 70101 Rp 50.000 2026-04-01',
    'konyol sekali candaannya',
    'anything baik tapi tetap waspada',
    'halo! apa kabar?',
  ];

  for (const sample of safeSamples) {
    assert.equal(bw.flag(sample), false, `Seharusnya aman, tetapi terdeteksi: "${sample}"`);
    assert.deepEqual(bw.badwords(sample), [], `badwords() seharusnya kosong untuk: "${sample}"`);
  }
});

test('menangkap kata kasar beserta variasi penyamaran, spasi, homoglyph, dan imbuhan', () => {
  const bw = new Badwords();
  const toxicSamples = [
    'anjing',
    'anjinggg banget',
    'anjing!',
    'anjinglah',
    'a n j i n g',
    'a . n . j . i . n . g',
    'a.n.j.i.n.g',
    'a_n_j_i_n_g',
    'k o n t o l',
    't a i',
    'mmk',
    'mmmmk',
    'm m k',
    'mmkmu',
    'b@c0t',
    'b@c0t!',
    'anj!ng',
    'k0nt0lmu',
    'g0bl0knya',
    't0l0lbanget',
    '45u',
    'b4b1',
    'halo,bego',
    'dasar/bacot',
    'dasarkontol',
    'bangsatnya',
    'ngentotin',
    'menggoblokkan',
    '𝐚𝐧𝐣𝐢𝐧𝐠',
    'a\u200bn\u200bj\u200bi\u200bn\u200bg',
    'аnjing', // Cyrillic 'а'
    'ᴀɴᴊɪɴɢ', // Latin small caps
    'what the fuck',
    'motherfucker',
    'https://kontol.example.com/tes',
  ];

  for (const sample of toxicSamples) {
    assert.equal(bw.flag(sample), true, `Seharusnya terdeteksi: "${sample}"`);
    assert.ok(bw.badwords(sample).length > 0, `badwords() seharusnya tidak kosong: "${sample}"`);
  }
});

test('censor() dan analyze() bekerja akurat untuk kata biasa maupun spasi', () => {
  const bw = new Badwords();

  assert.equal(bw.censor('anjing tolol banget'), '*** *** banget');
  assert.equal(bw.censor('dasar gblk', '[SENSOR]'), 'dasar [SENSOR]');
  assert.equal(bw.censor('dasar a n j i n g banget'), 'dasar *** banget');
  assert.equal(bw.censor('dasar a . n . j . i . n . g !'), 'dasar *** !');
  assert.equal(bw.censor('spesies—anjing laut hidup'), 'spesies—anjing laut hidup');
  assert.equal(bw.censor(''), '');

  const analysis = bw.analyze('anjing tolol banget');
  assert.deepEqual(analysis, {
    text: 'anjing tolol banget',
    words: 3,
    badwords: ['anjing', 'tolol'],
    count: 2,
    censored: '*** *** banget',
    locations: [0, 1],
  });

  const spacedAnalysis = bw.analyze('dasar a n j i n g banget');
  assert.deepEqual(spacedAnalysis, {
    text: 'dasar a n j i n g banget',
    words: 8,
    badwords: ['a n j i n g'],
    count: 1,
    censored: 'dasar *** banget',
    locations: [1],
  });

  assert.deepEqual(bw.analyze(''), {
    text: '',
    words: 0,
    badwords: [],
    count: 0,
    censored: '',
    locations: [],
  });
});

test('mendukung kustomisasi constructor dan opsi per-panggilan', () => {
  const custom = new Badwords({
    dictionary: ['anjing', 'bangsat', 'tolol'],
    whitelist: ['anjing laut', 'konyol'],
  });
  assert.equal(custom.flag('anjing'), true);
  assert.equal(custom.flag('anjing laut'), false);
  assert.equal(custom.flag('bego'), false);

  const extended = new Badwords({
    extraWords: ['rahasia'],
    extraWhitelist: ['anjing hitam'],
  });
  assert.equal(extended.flag('kata rahasia ini'), true);
  assert.equal(extended.flag('anjing hitam lucu'), false);
  assert.equal(extended.flag('anjing laut lucu'), false);

  const bw = new Badwords();
  assert.equal(bw.flag('kata rahasia ini', { extraWords: ['rahasia'] }), true);
  assert.equal(bw.flag('anjing', { whitelist: ['anjing'] }), false);
  assert.equal(bw.flag('anjing hitam lucu', { whitelist: ['anjing hitam'] }), false);

  // Opsi legacy dari v2 tidak memicu error
  const legacyOpts = new Badwords({ simThreshold: 0.85, consonantThreshold: 0.85 });
  assert.equal(legacyOpts.flag('kontrol kualitas'), false);
  assert.equal(legacyOpts.flag('k0nt0lmu'), true);
});

test('mengekspor helper word-filter (isToxic, findToxicWords, normalizeWord)', () => {
  assert.equal(typeof Badwords.isToxic, 'function');
  assert.equal(typeof Badwords.findToxicWords, 'function');
  assert.equal(typeof Badwords.normalizeWord, 'function');

  assert.equal(Badwords.normalizeWord('B@c000t!'), 'bacot');
  assert.equal(Badwords.normalizeWord('741'), '');
  assert.equal(Badwords.isToxic('kontrol kacang bangsa'), false);
  assert.equal(Badwords.isToxic('k0nt0lmu'), true);
  assert.deepEqual(Badwords.findToxicWords('dasar b@c0t'), ['b@c0t']);
  assert.equal(Badwords.isToxic('kata rahasia ini', { extraWords: ['rahasia'] }), true);
  assert.equal(Badwords.isToxic('anjing hitam lucu', { whitelist: ['anjing hitam'] }), false);
});

test('menangani input kosong atau bukan string dengan aman', () => {
  const bw = new Badwords();
  for (const input of ['', '   ', null, undefined, 123]) {
    assert.equal(bw.flag(input), false);
    assert.deepEqual(bw.badwords(input), []);
    assert.equal(bw.analyze(input).count, 0);
  }
  assert.equal(bw.censor(null), null);
  assert.equal(bw.censor(undefined), undefined);
});

test('mendukung import ESM default maupun named exports', async () => {
  const mod = await import('../index.js');
  const bw = new mod.default();
  assert.equal(bw.flag('kontrol kualitas'), false);
  assert.equal(bw.flag('k0nt0lmu'), true);
  assert.equal(mod.isToxic('a n j i n g'), true);
  assert.deepEqual(mod.findToxicWords('dasar b@c0t'), ['b@c0t']);
  assert.equal(mod.normalizeWord('B@c000t!'), 'bacot');
});
