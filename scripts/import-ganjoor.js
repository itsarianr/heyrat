#!/usr/bin/env node

const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const DATA_DIR = path.join(ROOT, 'data');
const GANJOOR_ROOT = process.env.GANJOOR_DATA_DIR || '/tmp/ganjoor-data';

const CATALOG = [
  {
    folder: '01-moulavi',
    slug: 'moulavi',
    books: [
      { file: '01-masnavi-daftar1.json', id: 'masnavi-daftar1', title: 'مثنوی معنوی - دفتر اول', series: 'مثنوی معنوی', volume: 'دفتر اول', cat: '/moulavi/masnavi/daftar1' },
      { file: '02-masnavi-daftar2.json', id: 'masnavi-daftar2', title: 'مثنوی معنوی - دفتر دوم', series: 'مثنوی معنوی', volume: 'دفتر دوم', cat: '/moulavi/masnavi/daftar2' },
      { file: '03-masnavi-daftar3.json', id: 'masnavi-daftar3', title: 'مثنوی معنوی - دفتر سوم', series: 'مثنوی معنوی', volume: 'دفتر سوم', cat: '/moulavi/masnavi/daftar3' },
      { file: '04-masnavi-daftar4.json', id: 'masnavi-daftar4', title: 'مثنوی معنوی - دفتر چهارم', series: 'مثنوی معنوی', volume: 'دفتر چهارم', cat: '/moulavi/masnavi/daftar4' },
      { file: '05-masnavi-daftar5.json', id: 'masnavi-daftar5', title: 'مثنوی معنوی - دفتر پنجم', series: 'مثنوی معنوی', volume: 'دفتر پنجم', cat: '/moulavi/masnavi/daftar5' },
      { file: '06-masnavi-daftar6.json', id: 'masnavi-daftar6', title: 'مثنوی معنوی - دفتر ششم', series: 'مثنوی معنوی', volume: 'دفتر ششم', cat: '/moulavi/masnavi/daftar6' },
      { file: '07-divan-shams.json', id: 'divan-shams', title: 'دیوان شمس - غزلیات', series: 'دیوان شمس', volume: 'غزلیات', cat: '/moulavi/shams/ghazalsh' },
      { file: '08-robaee-shams.json', id: 'robaee-shams', title: 'دیوان شمس - رباعیات', series: 'دیوان شمس', volume: 'رباعیات', cat: '/moulavi/shams/robaeesh' }
    ]
  },
  {
    folder: '02-hafez',
    slug: 'hafez',
    books: [
      { file: '01-ghazal.json', id: 'ghazal', title: 'غزلیات', cat: '/hafez/ghazal' },
      { file: '02-ghete.json', id: 'ghete', title: 'قطعات', cat: '/hafez/ghete' },
      { file: '03-ghaside.json', id: 'ghaside', title: 'قصاید', cat: '/hafez/ghaside' },
      { file: '04-robaee.json', id: 'robaee', title: 'رباعیات', cat: '/hafez/robaee2' },
      { file: '05-masnavi.json', id: 'masnavi', title: 'مثنوی', poems: ['/hafez/masnavi'] },
      { file: '06-saghiname.json', id: 'saghiname', title: 'ساقی‌نامه', poems: ['/hafez/saghiname'] }
    ]
  },
  {
    folder: '03-khayyam',
    slug: 'khayyam',
    books: [
      { file: '01-robaee.json', id: 'robaee', title: 'رباعیات', cat: '/khayyam/robaee' }
    ]
  },
  {
    folder: '04-saadi',
    slug: 'saadi',
    books: [
      { file: '01-ghazal.json', id: 'ghazal', title: 'غزلیات', cat: '/saadi/divan/ghazals' },
      { file: '02-boostan.json', id: 'boostan', title: 'بوستان', cat: '/saadi/boostan' },
      { file: '03-golestan.json', id: 'golestan', title: 'گلستان', cat: '/saadi/golestan' }
    ]
  },
  {
    folder: '05-saeb',
    slug: 'saeb',
    books: [
      { file: '01-ghazal.json', id: 'ghazal', title: 'غزلیات', cat: '/saeb/divan-saeb/ghazalkasa' }
    ]
  },
  {
    folder: '06-attar',
    slug: 'attar',
    books: [
      { file: '01-ghazal.json', id: 'ghazal', title: 'غزلیات', cat: '/attar/divana/ghazal-attar' },
      { file: '02-manteghotteyr.json', id: 'manteghotteyr', title: 'منطق‌الطیر', cat: '/attar/manteghotteyr' }
    ]
  },
  {
    folder: '07-bidel',
    slug: 'bidel',
    books: [
      { file: '01-ghazal.json', id: 'ghazal', title: 'غزلیات', cat: '/bidel/ghazalbi' }
    ]
  },
  {
    folder: '08-bahaee',
    slug: 'bahaee',
    books: [
      { file: '01-robaee.json', id: 'robaee', title: 'رباعیات', cat: '/bahaee/divan-baha/robaee-baha' }
    ]
  },
  {
    folder: '09-ferdousi',
    slug: 'ferdousi',
    books: [
      { file: '01-shahname.json', id: 'shahname', title: 'شاهنامه', cat: '/ferdousi/shahname' }
    ]
  },
  {
    folder: '10-nezami',
    slug: 'nezami',
    books: [
      { file: '01-makhzanolasrar.json', id: 'makhzanolasrar', title: 'مخزن الاسرار', cat: '/nezami/5ganj/makhzanolasrar' },
      { file: '02-khosro-shirin.json', id: 'khosro-shirin', title: 'خسرو و شیرین', cat: '/nezami/5ganj/khosro-shirin' },
      { file: '03-leyli-majnoon.json', id: 'leyli-majnoon', title: 'لیلی و مجنون', cat: '/nezami/5ganj/leyli-majnoon' },
      { file: '04-7peykar.json', id: '7peykar', title: 'هفت پیکر', cat: '/nezami/5ganj/7peykar' },
      { file: '05-sharafname.json', id: 'sharafname', title: 'اسکندرنامه - شرف‌نامه', cat: '/nezami/5ganj/sharafname' },
      { file: '06-kheradname.json', id: 'kheradname', title: 'اسکندرنامه - خردنامه', cat: '/nezami/5ganj/kheradname' }
    ]
  },
  {
    folder: '11-shahriar',
    slug: 'shahriar',
    books: [
      { file: '01-ghazal.json', id: 'ghazal', title: 'گزیدهٔ غزلیات', cat: '/shahriar/gozidegh' }
    ]
  },
  {
    folder: '12-iraj',
    slug: 'iraj',
    books: [
      { file: '01-ghaside.json', id: 'ghaside', title: 'قصیده‌ها', cat: '/iraj/ghaside' },
      { file: '02-ghazal.json', id: 'ghazal', title: 'غزل‌ها', cat: '/iraj/ghazal' },
      { file: '03-masnavi.json', id: 'masnavi', title: 'مثنوی‌ها', cat: '/iraj/masnavi' },
      { file: '04-ghete.json', id: 'ghete', title: 'قطعه‌ها', cat: '/iraj/ghete' },
      { file: '05-robaee.json', id: 'robaee', title: 'رباعی‌ها', cat: '/iraj/robaee' }
    ]
  },
  {
    folder: '13-babataher',
    slug: 'babataher',
    books: [
      { file: '01-dobeyti.json', id: 'dobeyti', title: 'دوبیتی‌ها', cat: '/babataher/2beytiha' }
    ]
  },
  {
    folder: '14-roodaki',
    slug: 'roodaki',
    books: [
      { file: '01-ghaside-ghete.json', id: 'ghaside-ghete', title: 'قصاید و قطعات', cat: '/roodaki/baghimande' },
      { file: '02-robaee.json', id: 'robaee', title: 'رباعیات', cat: '/roodaki/robaeer' },
      { file: '03-parakande.json', id: 'parakande', title: 'ابیات پراکنده', cat: '/roodaki/parakande' },
      { file: '04-masnavi.json', id: 'masnavi', title: 'مثنوی‌ها', cat: '/roodaki/masnaviha' }
    ]
  },
  {
    folder: '15-sanaee',
    slug: 'sanaee',
    books: [
      { file: '01-divan.json', id: 'divan', title: 'دیوان اشعار', cat: '/sanaee/divans' },
      { file: '02-hadighe.json', id: 'hadighe', title: 'حدیقة الحقیقه', cat: '/sanaee/hadighe' }
    ]
  },
  {
    folder: '16-obeyd',
    slug: 'obeyd',
    books: [
      { file: '01-divan.json', id: 'divan', title: 'دیوان اشعار', cat: '/obeyd/divan-obeyd' },
      { file: '02-oshaghname.json', id: 'oshaghname', title: 'عشاق‌نامه', cat: '/obeyd/oshaghname-obeyd' }
    ]
  }
];

function ganjoorPath(fullUrl, suffix = '.json') {
  return path.join(GANJOOR_ROOT, 'poets', fullUrl.replace(/^\//, '') + suffix);
}

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, 'utf-8'));
}

function collectPoemRefs(catUrl) {
  const cat = readJson(ganjoorPath(catUrl, '/_cat.json'));
  const poems = [];
  for (const poem of cat.Poems || []) {
    poems.push({ title: poem.Title, fullUrl: poem.FullUrl });
  }
  for (const child of cat.ChildCats || []) {
    poems.push(...collectPoemRefs(child.FullUrl));
  }
  return poems;
}

function versesToCouplets(verses) {
  if (!Array.isArray(verses)) return [];

  const byIndex = new Map();
  const centered = [];

  for (const verse of verses) {
    const text = verse.Text || '';
    const position = verse.Position;
    if (position === 'Right' || position === 'Left') {
      const index = verse.CoupletIndex;
      if (index == null) continue;
      if (!byIndex.has(index)) byIndex.set(index, ['', '']);
      const couplet = byIndex.get(index);
      if (position === 'Right') couplet[0] = text;
      else couplet[1] = text;
    } else if (position === 'Centered' || position === 'Single') {
      centered.push([text, '']);
    }
  }

  return [...byIndex.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([, couplet]) => couplet)
    .concat(centered);
}

function sectionIdFromUrl(fullUrl, used) {
  const slug = fullUrl.split('/').filter(Boolean).pop();
  if (!used.has(slug)) {
    used.add(slug);
    return slug;
  }
  const fallback = fullUrl.replace(/^\//, '').replace(/\//g, '-');
  used.add(fallback);
  return fallback;
}

function convertPoem(ref, usedIds) {
  const poem = readJson(ganjoorPath(ref.fullUrl));
  const couplets = versesToCouplets(poem.Verses);
  if (couplets.length === 0) return null;
  return {
    id: sectionIdFromUrl(poem.FullUrl || ref.fullUrl, usedIds),
    title: poem.Title || ref.title,
    couplets
  };
}

function buildBook(poetInfo, bookSpec) {
  const usedIds = new Set();
  const refs = bookSpec.poems
    ? bookSpec.poems.map(fullUrl => ({ title: bookSpec.title, fullUrl }))
    : collectPoemRefs(bookSpec.cat);

  const sections = [];
  let skipped = 0;
  for (const ref of refs) {
    const section = convertPoem(ref, usedIds);
    if (!section) {
      skipped += 1;
      continue;
    }
    sections.push(section);
  }

  const book = {
    id: bookSpec.id,
    title: bookSpec.title,
    poet: {
      id: poetInfo.slug,
      name: poetInfo.name
    },
    sections
  };
  if (bookSpec.series) book.series = bookSpec.series;
  if (bookSpec.volume) book.volume = bookSpec.volume;

  return {
    book,
    sourceCount: refs.length,
    skipped
  };
}

function poetName(slug) {
  const poet = readJson(path.join(GANJOOR_ROOT, 'poets', slug, 'poet.json'));
  return poet.Nickname || poet.Name || slug;
}

function writeBook(folder, file, book) {
  const dir = path.join(DATA_DIR, folder);
  fs.mkdirSync(dir, { recursive: true });
  const target = path.join(dir, file);
  fs.writeFileSync(target, `${JSON.stringify(book, null, 2)}\n`);
  return target;
}

function cleanupPoetFolder(folder, keepFiles) {
  const dir = path.join(DATA_DIR, folder);
  if (!fs.existsSync(dir)) return;
  for (const name of fs.readdirSync(dir)) {
    if (!name.endsWith('.json')) continue;
    if (!keepFiles.has(name)) {
      fs.unlinkSync(path.join(dir, name));
      console.log(`  removed stale ${folder}/${name}`);
    }
  }
}

function main() {
  if (!fs.existsSync(path.join(GANJOOR_ROOT, 'poets'))) {
    throw new Error(`Ganjoor data not found at ${GANJOOR_ROOT}. Clone ganjoor/ganjoor-data first.`);
  }

  console.log(`Reading ganjoor data from ${GANJOOR_ROOT}`);

  for (const poetSpec of CATALOG) {
    const name = poetName(poetSpec.slug);
    const poetInfo = { slug: poetSpec.slug, name };
    const keepFiles = new Set(poetSpec.books.map(book => book.file));
    console.log(`\n${name} (${poetSpec.slug})`);

    for (const bookSpec of poetSpec.books) {
      const started = Date.now();
      const { book, sourceCount, skipped } = buildBook(poetInfo, bookSpec);
      writeBook(poetSpec.folder, bookSpec.file, book);
      console.log(
        `  ${bookSpec.id}: ${book.sections.length} poems` +
          (skipped ? ` (${skipped} skipped)` : '') +
          ` / ${sourceCount} source [${Date.now() - started}ms]`
      );
    }

    cleanupPoetFolder(poetSpec.folder, keepFiles);
  }

  const legacyMoulana = path.join(DATA_DIR, '01-moulana');
  if (fs.existsSync(legacyMoulana)) {
    fs.rmSync(legacyMoulana, { recursive: true, force: true });
    console.log('\nremoved data/01-moulana');
  }

  console.log('\nImport complete.');
}

main();
