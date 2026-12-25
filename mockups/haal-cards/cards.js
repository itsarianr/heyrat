// Mockup only. Open index.html, or ?card=<id>&c=<couplet> for one full-size card.
const COUPLETS = {
  dard: { label: 'حافظ', v: ['سینه مالامال درد است ای دریغا مرهمی', 'دل ز تنهایی به جان آمد خدا را همدمی'], poet: 'حافظ', mood: 'دلتنگ' },
  mast: { label: 'باباطاهر', v: ['شب تاریک و سنگستان و مو مست', 'قدح از دست مو افتاد و نشکست'], poet: 'باباطاهر', mood: 'سرمست' },
  short: { label: 'کوتاه', v: ['بس که در منظر تو حیرانم', 'صورتت را صفت نمی‌دانم'], poet: 'سعدی', mood: 'حیران' },
  khayyam: { label: 'خیام', v: ['مِی نوش، ندانی از کجا آمده‌ای', 'خوش باش، ندانی به کجا خواهی رفت'], poet: 'خیام', mood: 'رها' },
  long: { label: 'بلند', v: ['به غمزه سحری‌، به ناز جادو، به طره افسون‌، به قد قیامت', 'به خط بنفشه‌، به زلف سنبل‌، به چشم نرگس‌، به رخ‌ گلستان'], poet: 'بیدل', mood: 'عاشق' },
  erab: { label: 'با اعراب', v: ['حضوری گر همی‌خواهی، از او غایب مشو حافظ!', 'مَتیٰ ما تَلْقَ مَنْ تَهْویٰ، دَعِ الدُّنْیا وَ اَهْمِلْها'], poet: 'حافظ', mood: 'آرام' }
};
const PLACE = 'کافه‌ای در رشت';
const WHEN = 'چهارشنبه، نیمه‌شب، ۲ دی';
const URL_TEXT = 'heyraan.com/arian';

// Seeded random numbers keep every render the same.
function rng(seed) {
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}
const svg = inner => `<svg viewBox="0 0 1080 1920" aria-hidden="true">${inner}</svg>`;

function moonArt() {
  const r = rng(7);
  let stars = '';
  for (let i = 0; i < 130; i++) {
    const y = r() ** 1.5 * 1150;
    stars += `<circle cx="${(r() * 1080).toFixed()}" cy="${y.toFixed()}" r="${(0.8 + r() * 2.2).toFixed(1)}" fill="#fff3df" opacity="${(0.25 + r() * 0.6).toFixed(2)}"/>`;
  }
  return svg(`
    <defs>
      <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#101a4a"/><stop offset=".38" stop-color="#2b3377"/>
        <stop offset=".6" stop-color="#6a4a86"/><stop offset=".74" stop-color="#b8647c"/><stop offset=".84" stop-color="#e79a78"/>
      </linearGradient>
      <filter id="moonTex" x="0" y="0" width="1" height="1">
        <feTurbulence type="fractalNoise" baseFrequency=".011" numOctaves="4" seed="4"/>
        <feColorMatrix values="0 0 0 0 .72  0 0 0 0 .62  0 0 0 0 .55  1.9 0 0 0 -.78"/>
        <feComposite in2="SourceGraphic" operator="in" result="t"/>
        <feMerge><feMergeNode in="SourceGraphic"/><feMergeNode in="t"/></feMerge>
      </filter>
    </defs>
    <rect width="1080" height="1920" fill="url(#sky)"/>${stars}
    <circle cx="300" cy="415" r="165" fill="#fbe7c6" filter="url(#moonTex)"/>
    <g transform="translate(0 75)"><path d="M0 1400 L120 1372 L230 1330 L330 1275 L420 1212 L500 1150 L556 1112 L590 1104 L622 1110 L650 1106 L684 1124 L742 1186 L812 1262 L890 1322 L980 1362 L1080 1385 V1920 H0Z" fill="#5b3f78"/>
    <path d="M446 1192 L500 1150 L556 1112 L590 1104 L622 1110 L650 1106 L684 1124 L742 1186 L778 1225 L748 1212 L726 1190 L730 1236 L700 1196 L678 1178 L672 1262 L650 1200 L630 1172 L612 1222 L596 1186 L578 1168 L556 1250 L546 1200 L530 1180 L500 1222 L502 1186 L484 1180Z" fill="#f3cdbb"/></g>
    <path d="M0 1440 C160 1370 270 1400 420 1385 S700 1330 830 1372 S1010 1400 1080 1360 V1920 H0Z" fill="#35295f"/>
    <path d="M0 1600 C200 1540 380 1640 600 1590 S930 1560 1080 1620 V1920 H0Z" fill="#1d1a48"/>`);
}

function posterArt() {
  return svg(`<circle cx="230" cy="1010" r="760" fill="#ff8a1f"/><circle cx="230" cy="1010" r="470" fill="#ffc62e"/>`);
}

function star(cx, cy, R) {
  const pts = [];
  for (let i = 0; i < 16; i++) {
    const a = (i * Math.PI) / 8;
    const q = i % 2 ? R * 0.7654 : R;
    pts.push(`${(cx + q * Math.cos(a)).toFixed(1)},${(cy + q * Math.sin(a)).toFixed(1)}`);
  }
  return pts.join(' ');
}
function tileArt() {
  const r = rng(21);
  const P = 180;
  const glaze = ['#1fa7a3', '#27b3ab', '#179a9c', '#35b9ad', '#1593a0'];
  let out = '<rect width="1080" height="1920" fill="#f1e6cf"/>';
  // Cross tiles sit at the center of each cell, between four stars.
  for (let y = -1; y < 12; y++) for (let x = -1; x < 7; x++) {
    const cobalt = ['#17439a', '#123a8a', '#1c4ca8'][Math.floor(r() * 3)];
    out += `<rect x="${x * P}" y="${y * P - 30}" width="${P}" height="${P}" fill="${cobalt}"/>`;
  }
  for (let y = 0; y < 12; y++) for (let x = 0; x < 7; x++) {
    const cx = x * P, cy = y * P - 30;
    out += `<polygon points="${star(cx, cy, 90)}" fill="${glaze[Math.floor(r() * 5)]}" stroke="#f1e6cf" stroke-width="5"/>`;
    out += `<polygon points="${star(cx, cy, 52)}" fill="#f7efdc"/><polygon points="${star(cx, cy, 34)}" fill="#17439a"/><circle cx="${cx}" cy="${cy}" r="11" fill="#e8a723"/>`;
    const mx = cx + 90, my = cy + 90;
    for (let k = 0; k < 4; k++) out += `<ellipse cx="${mx}" cy="${my - 24}" rx="9" ry="20" fill="#f7efdc" transform="rotate(${k * 90} ${mx} ${my})"/>`;
    out += `<circle cx="${mx}" cy="${my}" r="7" fill="#e8a723"/>`;
  }
  const arch = i => `M${90 + i} ${1580 - i} V${690} C${90 + i} ${480 + i * .6} 390 ${430 + i} 540 ${280 + i * 1.5} C690 ${430 + i} ${990 - i} ${480 + i * .6} ${990 - i} 690 V${1580 - i}Z`;
  out += `<path d="${arch(0)}" fill="#f1e6cf"/><path d="${arch(9)}" fill="#1fa7a3"/><path d="${arch(30)}" fill="#e8a723"/><path d="${arch(35)}" fill="#0f2f78"/>`;
  out += `<polygon points="${star(540, 520, 58)}" fill="#1fa7a3"/><polygon points="${star(540, 520, 36)}" fill="#f7efdc"/><circle cx="540" cy="520" r="13" fill="#e8a723"/>`;
  return svg(out);
}

function dotsArt() {
  // Shapes and spacing come from the logo file. Only the colors are new.
  const colors = ['#ff9d80', '#8fd8c6', '#f7d44c'];
  return svg(`<g transform="translate(90 270) scale(1.45)">${LOGO.map((d, i) => `<path d="${d}" fill="${colors[i]}"/>`).join('')}</g>`);
}

// One line for each verse. The font shrinks until the longer line fits.
const CARDS = {
  mahtab: { name: 'مهتاب', art: moonArt, c: 'dard', width: 880, max: 74 },
  poster: { name: 'پوستر', art: posterArt, c: 'khayyam', width: 920, max: 110, fill: true },
  kashi: { name: 'کاشی', art: tileArt, c: 'mast', width: 770, max: 80 },
  noghte: { name: 'سه‌نقطه', art: dotsArt, c: 'short', width: 900, max: 84 }
};

const icon = body => `<svg viewBox="0 0 24 24" aria-hidden="true">${body}</svg>`;
const PIN = icon('<path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/>');
const MOON = icon('<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>');

function fit(card, spec, v) {
  const verse = card.querySelector('.verse');
  verse.innerHTML = v.map((m, i) => `<span class="line ${i ? 'second' : 'first'}">${m}</span>`).join('');
  const lines = [...verse.children];
  const widths = lines.map(el => { el.style.fontSize = '100px'; return el.offsetWidth; });
  const same = Math.min(spec.max, (spec.width / Math.max(...widths)) * 100);
  lines.forEach((el, i) => {
    // Poster style: each line fills the width.
    el.style.fontSize = `${spec.fill ? Math.min(spec.max, (spec.width / widths[i]) * 100) : same}px`;
  });
}

const params = new URLSearchParams(location.search);
const state = { c: params.get('c'), mood: params.get('mood') !== '0', place: params.get('place') !== '0' };
const gallery = document.getElementById('gallery');

function render() {
  gallery.innerHTML = '';
  for (const [id, spec] of Object.entries(CARDS)) {
    if (params.get('card') && params.get('card') !== id) continue;
    const data = COUPLETS[state.c] || COUPLETS[spec.c];
    const chips = [
      state.mood && `<span class="chip">${MOON}${data.mood}</span>`,
      state.place && `<span class="chip">${PIN}${PLACE}</span>`
    ].filter(Boolean).join('');
    const slot = document.createElement('div');
    slot.className = 'slot';
    slot.innerHTML = `<div class="slot__frame"><article class="card ${id}">${spec.art()}
      <div class="poem"><div class="verse"></div><p class="poet">${data.poet}</p></div>
      <div class="meta">
        <div class="moment">${chips ? `<div class="chips">${chips}</div>` : ''}<p>${WHEN}</p></div>
        <p><span class="url">${URL_TEXT}</span></p>
      </div>
    </article></div><p>${spec.name}</p>`;
    gallery.append(slot);
    fit(slot.querySelector('.card'), spec, data.v);
  }
}

const group = document.getElementById('couplets');
[['', 'پیش‌فرض'], ...Object.entries(COUPLETS).map(([k, c]) => [k, c.label])].forEach(([k, label]) => {
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = label;
  b.setAttribute('aria-pressed', String((state.c || '') === k));
  b.onclick = () => {
    state.c = k;
    group.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
    render();
  };
  group.append(b);
});
for (const key of ['mood', 'place']) {
  const box = document.getElementById(key);
  box.checked = state[key];
  box.onchange = () => { state[key] = box.checked; render(); };
}
if (params.get('card')) document.body.classList.add('single');
if (params.get('bg')) document.body.classList.add('bg');
Promise.all(['Ravi', 'AmiriB', 'Nastaliq'].map(f => document.fonts.load(`40px ${f}`, 'حال'))).then(render);
