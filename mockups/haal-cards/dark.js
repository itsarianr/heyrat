// Mockup only. Open dark.html, or ?card=<id>&c=<couplet> for one full-size card.
const COUPLETS = {
  short: { label: 'کوتاه', v: ['بس که در منظر تو حیرانم', 'صورتت را صفت نمی‌دانم'], poet: 'سعدی', mood: 'حیران' },
  dard: { label: 'حافظ', v: ['سینه مالامال درد است ای دریغا مرهمی', 'دل ز تنهایی به جان آمد خدا را همدمی'], poet: 'حافظ', mood: 'دلتنگ' },
  long: { label: 'بلند', v: ['به غمزه سحری‌، به ناز جادو، به طره افسون‌، به قد قیامت', 'به خط بنفشه‌، به زلف سنبل‌، به چشم نرگس‌، به رخ‌ گلستان'], poet: 'بیدل', mood: 'دل‌خوش' },
  two: { label: 'دو بیت', v: ['سینه مالامال درد است ای دریغا مرهمی', 'دل ز تنهایی به جان آمد خدا را همدمی', 'چشم آسایش که دارد از سپهر تیزرو', 'ساقیا جامی به من ده تا بیاسایم دمی'], poet: 'حافظ', mood: 'خسته' }
};
const PLACE = 'کافه‌ای در رشت';
const WHEN = 'شنبه، شب، ۵ دی';
const URL_TEXT = 'heyraan.com/arian';

const svg = inner => `<svg viewBox="0 0 1080 1920" aria-hidden="true">${inner}</svg>`;
const f = n => n.toFixed(1);

// Gray smoke in shadow: warped noise, drawn per pixel so dark tones stay smooth.
let shadeURL = '';
function shadeArt() {
  if (!shadeURL) {
    const W = 1080, H = 1920;
    const canvas = document.createElement('canvas');
    canvas.width = W; canvas.height = H;
    const ctx = canvas.getContext('2d');
    const img = ctx.createImageData(W, H);
    const hash = (x, y) => {
      let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263)) | 0;
      h = Math.imul(h ^ (h >>> 13), 1274126177);
      return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
    };
    const ease = t => t * t * (3 - 2 * t);
    const noise = (x, y) => {
      const xi = Math.floor(x), yi = Math.floor(y), u = ease(x - xi), v = ease(y - yi);
      const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
      return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
    };
    const fbm = (x, y) => noise(x, y) * .57 + noise(x * 2.03 + 7, y * 2.03 + 3) * .29 + noise(x * 4.1 + 13, y * 4.1 + 11) * .14;
    const smooth = (a, b, x) => ease(Math.min(1, Math.max(0, (x - a) / (b - a))));
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const px = x / 430, py = y / 560;
      const qx = fbm(px + 1.7, py + 9.2), qy = fbm(px + 8.3, py + 2.8);
      const n = fbm(px + 2.4 * qx + 4, py + 2.4 * qy);
      const body = Math.pow(smooth(.3, .82, n), 1.7);
      const fade = 1 - smooth(720, 1250, y);       // keep the poem area calm
      const side = .45 + .55 * smooth(0, 1, x / W); // light comes from the right
      const grain = (hash(x + 91, y + 17) - .5) * 9;
      const g = 9 + body * fade * side * 92 + grain;
      const i = (y * W + x) * 4;
      img.data[i] = g; img.data[i + 1] = g; img.data[i + 2] = g + 1; img.data[i + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    shadeURL = canvas.toDataURL('image/png');
  }
  return svg(`<image href="${shadeURL}" width="1080" height="1920"/>`);
}

const CARDS = {
  sayeh: { name: 'سایه', art: shadeArt, width: 900, max: 82, multi: 52 }
};

const icon = body => `<svg viewBox="0 0 24 24" aria-hidden="true">${body}</svg>`;
const PIN = icon('<path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/>');
const MOON = icon('<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>');

// One line for each verse. The font shrinks until the longest line fits.
function fit(card, spec, v) {
  const verse = card.querySelector('.verse');
  verse.innerHTML = v.map((m, i) => `<span class="line ${i % 2 ? 'second' : 'first'}">${m}</span>`).join('');
  const lines = [...verse.children];
  const widths = lines.map(el => { el.style.fontSize = '100px'; return el.offsetWidth; });
  const size = Math.min(v.length > 2 ? spec.multi : spec.max, (spec.width / Math.max(...widths)) * 100);
  lines.forEach((el, i) => {
    el.style.fontSize = `${size}px`;
    if (i === 2) el.style.marginTop = '40px';
  });
}

const params = new URLSearchParams(location.search);
const state = { c: params.get('c') || 'short', mood: params.get('mood') !== '0', place: params.get('place') !== '0' };
const gallery = document.getElementById('gallery');

function render() {
  gallery.innerHTML = '';
  const data = COUPLETS[state.c] || COUPLETS.short;
  for (const [id, spec] of Object.entries(CARDS)) {
    if (params.get('card') && params.get('card') !== id) continue;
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
Object.entries(COUPLETS).forEach(([k, c]) => {
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = c.label;
  b.setAttribute('aria-pressed', String(state.c === k));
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
Promise.all(['Ravi', 'AmiriB', 'Nastaliq'].map(n => document.fonts.load(`40px ${n}`, 'حال'))).then(render);
