const poems = require('./poems');

// Tiered search over all couplets, all in memory.
//   Tier 1 "exact": normalized query is a substring of one verse.
//   Tier 2 "words": every query word appears in the couplet (any order).
//   Tier 3 "fuzzy": every query word matches a couplet word within a small
//                   edit distance (typos, Persian homophone letters).
// Results of a lower tier always come before results of a higher tier.

const TOKEN_SPLIT = /[^\p{L}\p{N}]+/u;
const MAX_FUZZY_RANK = 5000; // max candidates we rank in tier 2 / tier 3
const MAX_RESULTS = 2000;
const MAX_QUERY_LEN = 100;
const MAX_TOKENS = 8;
const CACHE_SIZE = 50;

// Letters that sound alike in Persian. Used only for fuzzy comparison.
const FOLD_MAP = {
  'ئ': 'ی', 'ؤ': 'و', 'گ': 'ک',
  'ث': 'س', 'ص': 'س',
  'ذ': 'ز', 'ض': 'ز', 'ظ': 'ز',
  'ط': 'ت', 'ح': 'ه', 'غ': 'ق'
};
const FOLD_RE = /[ئؤگثصذضظطحغ]/g;
const fold = word => word.replace(FOLD_RE, ch => FOLD_MAP[ch]);

function tokenize(text) {
  return text.split(TOKEN_SPLIT).filter(Boolean);
}

function maxDistanceFor(len) {
  if (len < 4) return 0;
  if (len < 7) return 1;
  return 2;
}

// Bounded Damerau-Levenshtein (optimal string alignment).
// Returns the distance, or -1 if it is bigger than max.
function boundedDistance(a, b, max) {
  const al = a.length;
  const bl = b.length;
  if (Math.abs(al - bl) > max) return -1;
  let prev2 = new Array(bl + 1);
  let prev = new Array(bl + 1);
  let cur = new Array(bl + 1);
  for (let j = 0; j <= bl; j++) prev[j] = j;
  for (let i = 1; i <= al; i++) {
    cur[0] = i;
    let rowMin = i;
    const ac = a.charCodeAt(i - 1);
    for (let j = 1; j <= bl; j++) {
      const cost = ac === b.charCodeAt(j - 1) ? 0 : 1;
      let v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
      if (
        i > 1 && j > 1 &&
        ac === b.charCodeAt(j - 2) &&
        a.charCodeAt(i - 2) === b.charCodeAt(j - 1)
      ) {
        v = Math.min(v, prev2[j - 2] + 1);
      }
      cur[j] = v;
      if (v < rowMin) rowMin = v;
    }
    if (rowMin > max) return -1;
    const t = prev2;
    prev2 = prev;
    prev = cur;
    cur = t;
  }
  return prev[bl] <= max ? prev[bl] : -1;
}

// ----- Build index -----

const buildStart = Date.now();

const poetIds = [];
const bookIds = [];
const docPoet = [];
const docBook = [];
const docSection = [];
const docCouplet = [];
const docText = []; // normalized verses of each couplet, joined by "\n"

const poetRefs = [];
const bookRefs = [];
const sectionRefs = [];

const postingsMap = new Map(); // word -> array of doc ids

for (const poet of poems.data.poets) {
  const poetIdx = poetRefs.push(poet) - 1;
  poetIds.push(poet.id);
  for (const book of poet.books) {
    const bookIdx = bookRefs.push(book) - 1;
    bookIds.push(book.id);
    for (const section of book.sections || []) {
      const sectionIdx = sectionRefs.push(section) - 1;
      section.couplets.forEach((couplet, coupletIdx) => {
        const id = docText.length;
        const text = couplet.map(v => poems.normalizePersian(v)).join('\n');
        docPoet.push(poetIdx);
        docBook.push(bookIdx);
        docSection.push(sectionIdx);
        docCouplet.push(coupletIdx);
        docText.push(text);
        for (const word of new Set(tokenize(text))) {
          const list = postingsMap.get(word);
          if (list) list.push(id);
          else postingsMap.set(word, [id]);
        }
      });
    }
  }
}

const DOC_COUNT = docText.length;

// Vocabulary, grouped by word length for fast fuzzy lookups.
const vocabWords = [...postingsMap.keys()];
const vocabFolded = vocabWords.map(fold);
const vocabByLen = [];
vocabWords.forEach((word, i) => {
  (vocabByLen[word.length] || (vocabByLen[word.length] = [])).push(i);
});

console.log(
  `Search index built: ${DOC_COUNT} couplets, ${vocabWords.length} words (${Date.now() - buildStart}ms)`
);

// ----- Helpers -----

// Words within distance of `token`. Returns Map(word -> distance).
const fuzzyWordCache = new Map();
function fuzzyWords(token) {
  const cached = fuzzyWordCache.get(token);
  if (cached) return cached;

  const result = new Map();
  if (postingsMap.has(token)) result.set(token, 0);

  const max = maxDistanceFor(token.length);
  if (max > 0) {
    const folded = fold(token);
    for (let len = folded.length - max; len <= folded.length + max; len++) {
      const bucket = vocabByLen[len];
      if (!bucket) continue;
      for (const i of bucket) {
        const word = vocabWords[i];
        if (result.has(word)) continue;
        const d = boundedDistance(folded, vocabFolded[i], max);
        if (d >= 0) result.set(word, Math.max(d, 1));
      }
    }
  }

  if (fuzzyWordCache.size > 500) fuzzyWordCache.clear();
  fuzzyWordCache.set(token, result);
  return result;
}

function intersect(lists) {
  lists.sort((a, b) => a.length - b.length);
  let result = lists[0];
  for (let i = 1; i < lists.length && result.length; i++) {
    const set = new Set(lists[i]);
    result = result.filter(id => set.has(id));
  }
  return result;
}

function unionSorted(lists) {
  if (lists.length === 1) return lists[0];
  return [...new Set(lists.flat())];
}

// ----- Search -----

const resultCache = new Map();

function runSearch(normalizedQuery, poetId, bookId) {
  const inScope = id =>
    (!poetId || poetIds[docPoet[id]] === poetId) &&
    (!bookId || bookIds[docBook[id]] === bookId);

  const used = new Uint8Array(DOC_COUNT);
  const hits = []; // { id, tier }

  // Tier 1: exact substring
  for (let id = 0; id < DOC_COUNT; id++) {
    if (!inScope(id)) continue;
    if (docText[id].includes(normalizedQuery)) {
      used[id] = 1;
      hits.push({ id, tier: 'exact' });
      if (hits.length >= MAX_RESULTS) return hits;
    }
  }

  const tokens = [...new Set(tokenize(normalizedQuery))].slice(0, MAX_TOKENS);
  if (!tokens.length) return hits;

  // Tier 2: all words present (needs 2+ words; 1 word is covered by tier 1)
  if (tokens.length > 1) {
    const lists = tokens.map(t => postingsMap.get(t));
    if (lists.every(Boolean)) {
      const found = intersect(lists.slice())
        .filter(id => !used[id] && inScope(id))
        .slice(0, MAX_FUZZY_RANK * 4);
      const ranked = found.map(id => {
        // Words in the same order as typed rank higher.
        let pos = -1;
        let ordered = 0;
        for (const t of tokens) {
          const p = docText[id].indexOf(t, pos + 1);
          if (p < 0) { ordered = 1; break; }
          pos = p;
        }
        return { id, score: ordered };
      });
      ranked.sort((a, b) => a.score - b.score || a.id - b.id);
      for (const r of ranked) {
        used[r.id] = 1;
        hits.push({ id: r.id, tier: 'words' });
        if (hits.length >= MAX_RESULTS) return hits;
      }
    }
  }

  // Tier 3: fuzzy words
  const perToken = tokens.map(fuzzyWords);
  if (perToken.every(m => m.size > 0)) {
    const lists = perToken.map(m =>
      unionSorted([...m.keys()].map(w => postingsMap.get(w)))
    );
    const found = intersect(lists.map(l => l.slice()))
      .filter(id => !used[id] && inScope(id))
      .slice(0, MAX_FUZZY_RANK);
    const ranked = found.map(id => {
      const words = new Set(tokenize(docText[id]));
      let total = 0;
      for (const m of perToken) {
        let best = Infinity;
        for (const w of words) {
          const d = m.get(w);
          if (d !== undefined && d < best) best = d;
        }
        total += best === Infinity ? 3 : best;
      }
      return { id, score: total };
    });
    ranked.sort((a, b) => a.score - b.score || a.id - b.id);
    for (const r of ranked) {
      hits.push({ id: r.id, tier: 'fuzzy' });
      if (hits.length >= MAX_RESULTS) return hits;
    }
  }

  return hits;
}

// ----- Highlighting -----
// Returns [start, end] ranges in the ORIGINAL verse text.

const DIACRITIC_RE = /[\u064B-\u065F\u0670\u06D6-\u06ED\u200C]/;

function normalizeWithMap(verse) {
  let norm = '';
  const map = [];
  for (let i = 0; i < verse.length; i++) {
    const n = poems.normalizePersian(verse[i]);
    for (let k = 0; k < n.length; k++) map.push(i);
    norm += n;
  }
  return { norm, map };
}

function toOriginalRange(verse, map, start, end) {
  const from = map[start];
  let to = map[end - 1] + 1;
  while (to < verse.length && DIACRITIC_RE.test(verse[to])) to++;
  return [from, to];
}

function highlightVerse(verse, normalizedQuery, tokens) {
  const { norm, map } = normalizeWithMap(verse);

  // Whole query found: highlight it as one range.
  const at = norm.indexOf(normalizedQuery);
  if (at >= 0) return [toOriginalRange(verse, map, at, at + normalizedQuery.length)];

  // Otherwise highlight each word that matches a query word (or a fuzzy variant).
  const maps = tokens.map(fuzzyWords);
  const ranges = [];
  const wordRe = /[\p{L}\p{N}]+/gu;
  let m;
  while ((m = wordRe.exec(norm))) {
    if (maps.some(words => words.has(m[0]))) {
      ranges.push(toOriginalRange(verse, map, m.index, m.index + m[0].length));
    }
  }
  return ranges;
}

function search({ query, poetId, bookId, page = 1, pageSize = 20 }) {
  const normalizedQuery = poems.normalizePersian(query || '').trim().slice(0, MAX_QUERY_LEN);
  if (!normalizedQuery) return { results: [], total: 0, page: 1, hasMore: false };

  const key = `${poetId || ''}|${bookId || ''}|${normalizedQuery}`;
  let hits = resultCache.get(key);
  if (hits) {
    resultCache.delete(key); // refresh LRU position
  } else {
    hits = runSearch(normalizedQuery, poetId, bookId);
  }
  resultCache.set(key, hits);
  if (resultCache.size > CACHE_SIZE) {
    resultCache.delete(resultCache.keys().next().value);
  }

  const total = hits.length;
  const start = (page - 1) * pageSize;
  const tokens = [...new Set(tokenize(normalizedQuery))].slice(0, MAX_TOKENS);
  const results = hits.slice(start, start + pageSize).map(({ id, tier }) => {
    const poet = poetRefs[docPoet[id]];
    const book = bookRefs[docBook[id]];
    const section = sectionRefs[docSection[id]];
    const coupletIndex = docCouplet[id];
    return {
      poetId: poet.id,
      poetName: poet.name,
      bookId: book.id,
      bookTitle: book.title,
      sectionId: section.id,
      sectionTitle: section.title,
      verses: section.couplets[coupletIndex],
      highlights: section.couplets[coupletIndex].map(v =>
        highlightVerse(v, normalizedQuery, tokens)
      ),
      coupletIndex,
      match: tier
    };
  });

  return { results, total, page, hasMore: start + pageSize < total };
}

module.exports = { search };
