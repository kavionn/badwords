'use strict';

const DEFAULT_WORDS = require('./words.json');
const DEFAULT_WHITELIST = require('./whitelist.json');

const INVISIBLE_RE = /[\u00AD\u034F\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF]/g;
const COMBINING_MARKS_RE = /[\u0300-\u036f]/g;
const EDGE_PUNCT_RE = /^[.,!?;:'"()[\]{}<>~`/*_+-]+|[.,!?;:'"()[\]{}<>~`/*_+-]+$/g;
const PURE_SEPARATOR_RE = /^[.,!?;:'"()[\]{}<>~`/*_+-]+$/;
const TOKEN_NON_SPACE_RE = /[^\s\u00A0\u2013\u2014]+/g;
const URL_TOKEN_RE = /^(?:https?:\/\/|www\.)/i;
const ASCII_LETTER_RE = /[a-z]/;
const LEET_CHAR_RE = /[a-z0134579@$!]/;

// Pemetaan huruf homoglyph umum (Cyrillic & Latin small caps) ke ASCII.
const HOMOGLYPH_MAP = {
  а: 'a',
  е: 'e',
  о: 'o',
  р: 'p',
  с: 'c',
  у: 'y',
  х: 'x',
  і: 'i',
  ј: 'j',
  к: 'k',
  м: 'm',
  н: 'h',
  т: 't',
  в: 'b',
  ᴀ: 'a',
  ʙ: 'b',
  ᴄ: 'c',
  ᴅ: 'd',
  ᴇ: 'e',
  ғ: 'f',
  ɢ: 'g',
  ʜ: 'h',
  ɪ: 'i',
  ᴊ: 'j',
  ᴋ: 'k',
  ʟ: 'l',
  ᴍ: 'm',
  ɴ: 'n',
  ᴏ: 'o',
  ᴘ: 'p',
  ǫ: 'q',
  ʀ: 'r',
  ꜱ: 's',
  ᴛ: 't',
  ᴜ: 'u',
  ᴠ: 'v',
  ᴡ: 'w',
  ʏ: 'y',
  ᴢ: 'z',
};
const HOMOGLYPH_RE = new RegExp(`[${Object.keys(HOMOGLYPH_MAP).join('')}]`, 'g');

const LEET_MAP = {
  '@': 'a',
  4: 'a',
  1: 'i',
  '!': 'i',
  3: 'e',
  0: 'o',
  5: 's',
  $: 's',
  7: 't',
  9: 'g',
};
const LEET_RE = /[@41!305$79]/g;

// Akhiran percakapan Indonesia yang aman ditempelkan ke kata Tier 1 Indonesia.
const SAFE_ID_SUFFIXES = ['mu', 'ku', 'nya', 'lah', 'kah', 'pun', 'banget', 'bgt'];
const VERB_ID_SUFFIXES = ['an', 'in', 'kan'];

// Kata singkat dengan huruf ganda wajib (dicek sebelum kompresi ganda agar "MK" tidak cocok dengan "mmk").
const DEFAULT_UNCOLLAPSED_PATTERNS = [/^m{2,}k+(?:mu|ku|nya|lah|kah|pun|banget|bgt)?$/];

const preNormalizeText = (text) =>
  String(text || '')
    .normalize('NFKC')
    .replace(INVISIBLE_RE, '')
    .normalize('NFD')
    .replace(COMBINING_MARKS_RE, '')
    .toLowerCase()
    .replace(HOMOGLYPH_RE, (ch) => HOMOGLYPH_MAP[ch] || ch);

const collapseRepeated = (str) => str.replace(/(.)\1+/g, '$1');

const normalizeLettersRaw = (word, { allowLeet = true } = {}) => {
  const cleaned = preNormalizeText(word).replace(EDGE_PUNCT_RE, '');
  if (!cleaned) return '';

  // Hindari mengubah token angka/simbol murni (mis. nomor telepon, nominal, kode) menjadi kata lewat leetspeak.
  const hasLetter = ASCII_LETTER_RE.test(cleaned);
  const mapped = allowLeet && hasLetter ? cleaned.replace(LEET_RE, (ch) => LEET_MAP[ch] || ch) : cleaned;
  return mapped.replace(/[^a-z]/g, '');
};

const normalizeWord = (word, options = {}) => {
  const lettersOnly = normalizeLettersRaw(word, options);
  if (!lettersOnly) return '';

  return collapseRepeated(lettersOnly);
};

const normalizeLooseChar = (token) => {
  const cleaned = preNormalizeText(token).replace(EDGE_PUNCT_RE, '');
  if (!cleaned || cleaned.length !== 1 || !LEET_CHAR_RE.test(cleaned)) return null;
  const isRealLetter = ASCII_LETTER_RE.test(cleaned);
  const char = LEET_MAP[cleaned] || cleaned;
  return ASCII_LETTER_RE.test(char) ? { char, isRealLetter } : null;
};

const buildWordSet = (words = []) => {
  const set = new Set();
  for (const word of words) {
    const normalized = normalizeWord(word);
    if (normalized) set.add(normalized);
  }
  return set;
};

const buildWhitelistIndex = (entries = []) => {
  const words = new Set();
  const phrases = [];
  for (const entry of entries) {
    const pre = preNormalizeText(entry).trim();
    if (!pre) continue;
    const parts = pre
      .split(/\s+/)
      .map((part) => normalizeWord(part))
      .filter(Boolean);
    if (parts.length > 1) {
      phrases.push(parts);
    } else if (parts.length === 1) {
      words.add(parts[0]);
    }
  }
  return { words, phrases };
};

const findWhitelistedPositions = (normalizedTokens, phrases) => {
  const positions = new Set();
  for (const phrase of phrases) {
    const phraseLen = phrase.length;
    for (let i = 0; i <= normalizedTokens.length - phraseLen; i++) {
      let matched = true;
      for (let j = 0; j < phraseLen; j++) {
        if (normalizedTokens[i + j] !== phrase[j]) {
          matched = false;
          break;
        }
      }
      if (matched) {
        for (let j = 0; j < phraseLen; j++) positions.add(i + j);
      }
    }
  }
  return positions;
};

const matchesIdTier1WithSuffix = (norm, tier1IdSet) => {
  if (tier1IdSet.has(norm)) return true;

  for (const suffix of SAFE_ID_SUFFIXES) {
    if (norm.length > suffix.length + 2 && norm.endsWith(suffix)) {
      const base = norm.slice(0, -suffix.length);
      if (tier1IdSet.has(base)) return true;
    }
  }

  for (const suffix of VERB_ID_SUFFIXES) {
    if (norm.length > suffix.length + 3 && norm.endsWith(suffix)) {
      const base = norm.slice(0, -suffix.length);
      // Hindari tabrakan bentuk -in pada kata berakhiran -i (mis. colin).
      if (suffix === 'in' && base.endsWith('i')) continue;
      if (tier1IdSet.has(base)) return true;
    }
  }

  return false;
};

const isCandidateToxic = (rawLetters, config) => {
  if (!rawLetters || rawLetters.length <= 1) return false;
  const norm = collapseRepeated(rawLetters);
  if (!norm || norm.length <= 1) return false;
  if (config.whitelistWords.has(norm) || config.whitelistWords.has(rawLetters)) return false;

  if (config.uncollapsedPatterns.some((pattern) => pattern.test(rawLetters))) return true;
  if (matchesIdTier1WithSuffix(norm, config.tier1IdSet)) return true;
  if (config.tier1EnSet.has(norm)) return true;

  for (const stem of config.tier2List) {
    if (norm.length >= stem.length && norm.includes(stem)) return true;
  }

  return false;
};

const extractTokenCandidates = (rawToken) => {
  const candidates = [];

  if (URL_TOKEN_RE.test(rawToken)) {
    const parts = rawToken.split(/[/:?&=#._-]+/).filter(Boolean);
    for (const part of parts) {
      const raw = normalizeLettersRaw(part);
      if (raw) candidates.push(raw);
    }
    return candidates;
  }

  const collapsed = normalizeLettersRaw(rawToken);
  if (collapsed) candidates.push(collapsed);

  // Tangkap kata yang dipisah tanda baca tanpa spasi (mis. "halo,bego" atau "anjing/babi").
  const stripped = preNormalizeText(rawToken).replace(EDGE_PUNCT_RE, '');
  if (/[,;:/\\|()[\]{}"'?!.-]/.test(stripped)) {
    const subTokens = stripped.split(/[,;:/\\|()[\]{}"'?!.-]+/).filter(Boolean);
    if (subTokens.length > 1 && subTokens.some((part) => part.length >= 2)) {
      for (const part of subTokens) {
        const raw = normalizeLettersRaw(part);
        if (raw && !candidates.includes(raw)) candidates.push(raw);
      }
    }
  }

  return candidates;
};

const tokenizeWithPositions = (text) => {
  const tokens = [];
  const re = new RegExp(TOKEN_NON_SPACE_RE.source, 'g');
  let match;
  while ((match = re.exec(text)) !== null) {
    tokens.push({
      raw: match[0],
      start: match.index,
      end: match.index + match[0].length,
      index: tokens.length,
    });
  }
  return tokens;
};

const extractSpacedLetterRuns = (tokens, whitelistedPositions) => {
  const runs = [];
  let chars = [];
  let rawRun = [];
  let startTokenIndex = -1;
  let lastLetterRunLength = 0;
  let lastLetterTokenIndex = -1;
  let letterCount = 0;

  const flush = () => {
    if (chars.length >= 3 && letterCount >= 2 && startTokenIndex !== -1 && lastLetterTokenIndex !== -1) {
      const joined = chars.join('');
      if (joined) {
        runs.push({
          rawLetters: joined,
          raw: rawRun.slice(0, lastLetterRunLength).join(' '),
          startTokenIndex,
          endTokenIndex: lastLetterTokenIndex,
          startOffset: tokens[startTokenIndex].start,
          endOffset: tokens[lastLetterTokenIndex].end,
        });
      }
    }
    chars = [];
    rawRun = [];
    startTokenIndex = -1;
    lastLetterRunLength = 0;
    lastLetterTokenIndex = -1;
    letterCount = 0;
  };

  for (let i = 0; i < tokens.length; i++) {
    if (whitelistedPositions.has(i)) {
      flush();
      continue;
    }

    const token = tokens[i].raw;
    if (PURE_SEPARATOR_RE.test(token)) {
      if (chars.length > 0) rawRun.push(token);
      continue;
    }

    const single = normalizeLooseChar(token);
    if (single) {
      if (startTokenIndex === -1) startTokenIndex = i;
      chars.push(single.char);
      rawRun.push(token);
      lastLetterRunLength = rawRun.length;
      lastLetterTokenIndex = i;
      if (single.isRealLetter) letterCount += 1;
    } else {
      flush();
    }
  }
  flush();

  return runs;
};

const applyCensor = (text, matches, replacement = '***') => {
  if (!matches.length) return text;
  let result = '';
  let cursor = 0;
  for (const match of matches) {
    if (match.startOffset < cursor) continue;
    result += text.slice(cursor, match.startOffset) + replacement;
    cursor = match.endOffset;
  }
  result += text.slice(cursor);
  return result;
};

const resolveDictionaryOption = (dictionary) => {
  if (dictionary === undefined) {
    if (Array.isArray(DEFAULT_WORDS)) {
      return {
        id: DEFAULT_WORDS,
        en: [],
        stems: [],
        isCustom: false,
      };
    }
    return {
      id: Array.isArray(DEFAULT_WORDS.id) ? DEFAULT_WORDS.id : [],
      en: Array.isArray(DEFAULT_WORDS.en) ? DEFAULT_WORDS.en : [],
      stems: Array.isArray(DEFAULT_WORDS.stems) ? DEFAULT_WORDS.stems : [],
      isCustom: false,
    };
  }

  if (Array.isArray(dictionary)) {
    return {
      id: dictionary,
      en: [],
      stems: [],
      isCustom: true,
    };
  }

  if (dictionary && typeof dictionary === 'object') {
    return {
      id: Array.isArray(dictionary.id) ? dictionary.id : [],
      en: Array.isArray(dictionary.en) ? dictionary.en : [],
      stems: Array.isArray(dictionary.stems) ? dictionary.stems : [],
      isCustom: true,
    };
  }

  throw new TypeError('options.dictionary harus berupa array atau objek { id, en, stems }');
};

class Badwords {
  constructor(options = {}) {
    const dictSpec = resolveDictionaryOption(options.dictionary);
    const tier1IdSet = buildWordSet(dictSpec.id);

    if (Array.isArray(options.extraWords)) {
      for (const word of options.extraWords) {
        const norm = normalizeWord(word);
        if (norm) tier1IdSet.add(norm);
      }
    }

    const baseWhitelist = Array.isArray(options.whitelist) ? options.whitelist : DEFAULT_WHITELIST;
    const extraWhitelist = Array.isArray(options.extraWhitelist) ? options.extraWhitelist : [];
    const whitelistEntries = [...baseWhitelist, ...extraWhitelist];
    const whitelistIndex = buildWhitelistIndex(whitelistEntries);

    const uncollapsedPatterns = Array.isArray(options.uncollapsedPatterns)
      ? options.uncollapsedPatterns
      : dictSpec.isCustom
        ? []
        : DEFAULT_UNCOLLAPSED_PATTERNS;

    this._whitelistEntries = whitelistEntries;
    this._baseConfig = {
      tier1IdSet,
      tier1EnSet: buildWordSet(dictSpec.en),
      tier2List: [...buildWordSet(dictSpec.stems)],
      uncollapsedPatterns,
      whitelistWords: whitelistIndex.words,
      whitelistPhrases: whitelistIndex.phrases,
    };
  }

  _resolveCallConfig(options = {}) {
    const hasExtraWords = Array.isArray(options.extraWords) && options.extraWords.length > 0;
    const hasExtraWhitelist = Array.isArray(options.whitelist) && options.whitelist.length > 0;

    if (!hasExtraWords && !hasExtraWhitelist) {
      return this._baseConfig;
    }

    const tier1IdSet = hasExtraWords ? new Set(this._baseConfig.tier1IdSet) : this._baseConfig.tier1IdSet;
    if (hasExtraWords) {
      for (const word of options.extraWords) {
        const norm = normalizeWord(word);
        if (norm) tier1IdSet.add(norm);
      }
    }

    const whitelistIndex = hasExtraWhitelist
      ? buildWhitelistIndex([...this._whitelistEntries, ...options.whitelist])
      : {
          words: this._baseConfig.whitelistWords,
          phrases: this._baseConfig.whitelistPhrases,
        };

    return {
      tier1IdSet,
      tier1EnSet: this._baseConfig.tier1EnSet,
      tier2List: this._baseConfig.tier2List,
      uncollapsedPatterns: this._baseConfig.uncollapsedPatterns,
      whitelistWords: whitelistIndex.words,
      whitelistPhrases: whitelistIndex.phrases,
    };
  }

  _detect(text, options = {}) {
    if (typeof text !== 'string' || !text.trim()) {
      return { tokens: [], matches: [] };
    }

    const config = this._resolveCallConfig(options);
    const tokens = tokenizeWithPositions(text);
    if (!tokens.length) {
      return { tokens: [], matches: [] };
    }

    const normalizedTokens = tokens.map((token) => normalizeWord(token.raw));
    const whitelistedPositions = findWhitelistedPositions(normalizedTokens, config.whitelistPhrases);
    const matches = [];

    for (let i = 0; i < tokens.length; i++) {
      if (whitelistedPositions.has(i)) continue;
      const candidates = extractTokenCandidates(tokens[i].raw);
      if (candidates.some((candidate) => isCandidateToxic(candidate, config))) {
        matches.push({
          raw: tokens[i].raw,
          startTokenIndex: i,
          endTokenIndex: i,
          startOffset: tokens[i].start,
          endOffset: tokens[i].end,
        });
      }
    }

    const spacedRuns = extractSpacedLetterRuns(tokens, whitelistedPositions);
    for (const run of spacedRuns) {
      if (isCandidateToxic(run.rawLetters, config)) {
        matches.push({
          raw: run.raw,
          startTokenIndex: run.startTokenIndex,
          endTokenIndex: run.endTokenIndex,
          startOffset: run.startOffset,
          endOffset: run.endOffset,
        });
      }
    }

    matches.sort((a, b) => a.startOffset - b.startOffset || a.endOffset - b.endOffset);
    return { tokens, matches };
  }

  normalizeWord(word, options = {}) {
    return normalizeWord(word, options);
  }

  findToxicWords(text, options = {}) {
    return this._detect(text, options).matches.map((match) => match.raw);
  }

  badwords(text, options = {}) {
    return this.findToxicWords(text, options);
  }

  isToxic(text, options = {}) {
    return this._detect(text, options).matches.length > 0;
  }

  flag(text, options = {}) {
    return this.isToxic(text, options);
  }

  censor(text, replacement = '***', options = {}) {
    if (typeof text !== 'string' || !text) return text;
    const { matches } = this._detect(text, options);
    return applyCensor(text, matches, replacement);
  }

  analyze(text, options = {}) {
    if (typeof text !== 'string' || !text) {
      return { text: '', words: 0, badwords: [], count: 0, censored: '', locations: [] };
    }
    const { tokens, matches } = this._detect(text, options);
    return {
      text,
      words: tokens.length,
      badwords: matches.map((match) => match.raw),
      count: matches.length,
      censored: applyCensor(text, matches, '***'),
      locations: matches.map((match) => match.startTokenIndex),
    };
  }
}

const defaultInstance = new Badwords();

const findToxicWords = (text, options = {}) => defaultInstance.findToxicWords(text, options);
const isToxic = (text, options = {}) => defaultInstance.isToxic(text, options);

module.exports = Badwords;
module.exports.Badwords = Badwords;
module.exports.isToxic = isToxic;
module.exports.findToxicWords = findToxicWords;
module.exports.normalizeWord = normalizeWord;
