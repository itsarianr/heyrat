(function () {
  const WIDTH = 1080;
  const HEIGHT = 1920;
  const MONO = "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', monospace";
  const MOON_PATH = 'M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z';
  const PIN_PATH = 'M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 0 1 16 0Z';

  const STYLES = [
    { id: 'noghte', name: 'سه‌نقطه' },
    { id: 'kashi', name: 'کاشی' },
    { id: 'mahtab', name: 'مهتاب' },
    { id: 'sayeh', name: 'سایه' },
    { id: 'poster', name: 'پوستر' }
  ];

  const MOODS = ['دلتنگ', 'خسته', 'بی‌قرار', 'سرحال', 'حیران', 'آشفته', 'کلافه', 'بی‌حوصله', 'دل‌خوش', 'سرگردان', 'دل‌گیر', 'بی‌خیال'];

  const LOOK = {
    kashi: {
      align: 'center',
      x: 540,
      contentWidth: 810,
      verseFamily: 'HaalAmiri',
      verseWeight: 400,
      maxSize: 80,
      maxWidth: 770,
      lineHeight: 2,
      verse1: '#fffaf0',
      verse2: '#8fe3dc',
      poetFamily: 'HaalAmiri',
      poetWeight: 400,
      poetSize: 50,
      poetColor: '#f2bd4b',
      poetGap: 32,
      poem: { mode: 'centerBox', top: 640, height: 520 },
      multiTop: 568,
      metaBottom: 1460,
      metaColor: '#fffaf0',
      timeWeight: 500,
      chipBg: 'rgba(31,167,163,.24)',
      chipFg: '#d5f7f3',
      urlX: 160,
      urlBottom: 1512
    },
    mahtab: {
      align: 'center',
      x: 540,
      contentWidth: 920,
      verseFamily: 'HaalNastaliq',
      verseWeight: 400,
      maxSize: 74,
      maxWidth: 880,
      lineHeight: 2.3,
      verse1: '#fff3df',
      verse2: '#fff3df',
      poetFamily: 'HaalRavi',
      poetWeight: 700,
      poetSize: 42,
      poetColor: '#ffd9b8',
      poetGap: 24,
      poem: { mode: 'bottom', bottom: 1130 },
      multiTop: 608,
      multiBottom: 1168,
      metaBottom: 1720,
      metaColor: '#fff3df',
      timeWeight: 500,
      chipBg: 'rgba(255,243,223,.14)',
      chipFg: '#fff3df',
      urlX: 64,
      urlBottom: 1864
    },
    poster: {
      align: 'right',
      x: 1000,
      contentWidth: 920,
      verseFamily: 'HaalRavi',
      verseWeight: 900,
      maxSize: 110,
      maxWidth: 920,
      lineHeight: 1.6,
      fill: true,
      verse1: '#a80f3c',
      verse2: '#14357f',
      poetFamily: 'HaalRavi',
      poetWeight: 900,
      poetSize: 58,
      poetColor: '#14357f',
      poetGap: 36,
      poem: { mode: 'top', top: 620 },
      multiTop: 560,
      metaBottom: 1600,
      metaColor: '#5e0a24',
      timeWeight: 600,
      chipBg: '#5e0a24',
      chipFg: '#ffd66b',
      urlX: 64,
      urlBottom: 1864
    },
    noghte: {
      align: 'right',
      x: 990,
      contentWidth: 900,
      verseFamily: 'HaalRavi',
      verseWeight: 800,
      maxSize: 84,
      maxWidth: 900,
      lineHeight: 1.8,
      verse1: '#fff',
      verse2: '#ffc2ad',
      poetFamily: 'HaalRavi',
      poetWeight: 600,
      poetSize: 46,
      poetColor: '#f7d44c',
      poetGap: 28,
      poem: { mode: 'top', top: 890 },
      multiTop: 832,
      metaBottom: 1600,
      metaColor: '#fff',
      timeWeight: 500,
      chipBg: 'rgba(255,255,255,.13)',
      chipFg: '#fff',
      urlX: 64,
      urlBottom: 1864
    },
    sayeh: {
      align: 'right',
      x: 990,
      contentWidth: 900,
      verseFamily: 'HaalRavi',
      verseWeight: 700,
      maxSize: 82,
      maxWidth: 900,
      lineHeight: 1.85,
      verse1: '#ececee',
      verse2: '#a4a4aa',
      poetFamily: 'HaalRavi',
      poetWeight: 500,
      poetSize: 44,
      poetColor: '#6f6f76',
      poetGap: 28,
      poem: { mode: 'centerBox', top: 970, height: 450 },
      multiTop: 760,
      metaBottom: 1700,
      metaColor: '#77777e',
      timeWeight: 500,
      chipBg: 'rgba(255,255,255,.06)',
      chipFg: '#b9b9be',
      urlX: 64,
      urlBottom: 1864
    }
  };

  const FONT_LOADS = [
    '500 32px HaalRavi',
    '600 32px HaalRavi',
    '600 34px HaalRavi',
    '600 46px HaalRavi',
    '700 42px HaalRavi',
    '700 82px HaalRavi',
    '500 44px HaalRavi',
    '800 84px HaalRavi',
    '900 58px HaalRavi',
    '900 110px HaalRavi',
    '400 74px HaalNastaliq',
    '400 50px HaalAmiri',
    '400 80px HaalAmiri',
    '400 32px ' + MONO
  ];

  let readyPromise = null;
  const bgCache = {};

  function pageAssets() {
    return window.HAAL_ASSETS || {};
  }

  function asset(path, key) {
    const assets = pageAssets();
    if (key && assets[key]) return assets[key];
    return path;
  }

  function backgroundUrl(styleId) {
    const assets = pageAssets();
    if (assets.bg && assets.bg[styleId]) return assets.bg[styleId];
    return '/haal/bg/' + styleId + '.jpg';
  }

  function ensureFonts() {
    if (document.getElementById('haal-card-fonts')) return;
    const style = document.createElement('style');
    style.id = 'haal-card-fonts';
    style.textContent = [
      "@font-face{font-family:HaalRavi;src:url('" + asset('/Ravi-VF.ttf', 'ravi') + "') format('truetype');font-weight:100 900;}",
      "@font-face{font-family:HaalNastaliq;src:url('" + asset('/fonts/haal/NotoNastaliq.ttf', 'nastaliq') + "') format('truetype');font-weight:400 700;}",
      "@font-face{font-family:HaalAmiri;src:url('" + asset('/fonts/haal/Amiri-Bold.ttf', 'amiri') + "') format('truetype');font-weight:400;}"
    ].join('');
    document.head.appendChild(style);
  }

  function loadBackground(styleId) {
    if (bgCache[styleId]) return bgCache[styleId];
    bgCache[styleId] = new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('background load failed: ' + styleId));
      img.src = backgroundUrl(styleId);
    });
    return bgCache[styleId];
  }

  function ensureReady() {
    if (readyPromise) return readyPromise;
    ensureFonts();
    readyPromise = Promise.all([
      document.fonts.ready,
      ...FONT_LOADS.map(spec => document.fonts.load(spec, 'حال heyraan.com/arian')),
      ...STYLES.map(style => loadBackground(style.id))
    ]);
    return readyPromise;
  }

  function metrics(ctx, text) {
    const m = ctx.measureText(text || ' ');
    const ascent = m.fontBoundingBoxAscent;
    const descent = m.fontBoundingBoxDescent;
    return {
      width: m.width,
      ascent: Number.isFinite(ascent) ? ascent : 0,
      descent: Number.isFinite(descent) ? descent : 0
    };
  }

  function baselineFor(lineTop, lineHeight, box) {
    return lineTop + (lineHeight - (box.ascent + box.descent)) / 2 + box.ascent;
  }

  function setFont(ctx, weight, size, family) {
    ctx.font = weight + ' ' + size + 'px ' + family;
  }

  function fitSize(ctx, text, family, weight, maxSize, maxWidth) {
    setFont(ctx, weight, 100, family);
    const measured = Math.max(metrics(ctx, text).width, 0.01);
    return Math.min(maxSize, (maxWidth / measured) * 100);
  }

  function verseList(verses) {
    if (!Array.isArray(verses)) return [];
    return verses
      .map(verse => String(verse || '').trim())
      .filter(Boolean)
      .slice(0, 4);
  }

  function shortenPlace(ctx, place, maxTextWidth) {
    const raw = String(place || '');
    if (!raw) return '';
    if (metrics(ctx, raw).width <= maxTextWidth) return raw;
    let text = raw;
    while (text.length > 0 && metrics(ctx, text + '…').width > maxTextWidth) {
      text = text.slice(0, -1);
    }
    return (text || '') + '…';
  }

  function chipWidth(ctx, text) {
    setFont(ctx, 600, 34, 'HaalRavi');
    return 28 + 36 + 12 + metrics(ctx, text).width + 28;
  }

  function drawIcon(ctx, kind, x, y, color) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(36 / 24, 36 / 24);
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.fillStyle = 'none';
    ctx.stroke(new Path2D(kind === 'moon' ? MOON_PATH : PIN_PATH));
    if (kind === 'pin') {
      ctx.beginPath();
      ctx.arc(12, 10, 3, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawChip(ctx, look, text, icon, right, top) {
    setFont(ctx, 600, 34, 'HaalRavi');
    ctx.direction = 'rtl';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'alphabetic';
    const width = chipWidth(ctx, text);
    const left = right - width;
    const height = 73.8;
    ctx.beginPath();
    const r = height / 2;
    ctx.moveTo(left + r, top);
    ctx.arcTo(left + width, top, left + width, top + height, r);
    ctx.arcTo(left + width, top + height, left, top + height, r);
    ctx.arcTo(left, top + height, left, top, r);
    ctx.arcTo(left, top, left + width, top, r);
    ctx.closePath();
    ctx.fillStyle = look.chipBg;
    ctx.fill();

    drawIcon(ctx, icon, right - 28 - 36, top + (height - 36) / 2, look.chipFg);

    const box = metrics(ctx, text);
    const lineHeight = 34 * 1.7;
    const lineTop = top + (height - lineHeight) / 2;
    ctx.fillStyle = look.chipFg;
    ctx.fillText(text, right - 28 - 36 - 12, baselineFor(lineTop, lineHeight, box));
    return width;
  }

  function drawLine(ctx, text, x, lineTop, lineHeight, align) {
    const box = metrics(ctx, text);
    ctx.textAlign = align === 'center' ? 'center' : 'right';
    ctx.fillText(text, x, baselineFor(lineTop, lineHeight, box));
  }

  function poemFloor(look) {
    const chipsH = 73.8;
    const chipsGap = 18;
    const timeH = 51.2;
    const urlH = 55.2;
    const metaH = chipsH + chipsGap + timeH + 40 + urlH;
    return look.metaBottom - metaH - 36;
  }

  function drawPoem(ctx, look, verses, poetName) {
    const lines = verseList(verses);
    const multi = lines.length > 2;
    ctx.direction = 'rtl';
    ctx.textBaseline = 'alphabetic';

    const maxSize = multi ? Math.min(look.maxSize, look.fill ? 80 : 66) : look.maxSize;
    const nastaliq = look.verseFamily === 'HaalNastaliq';
    const lineRatio = multi ? (nastaliq ? 1.94 : Math.min(look.lineHeight, 1.62)) : look.lineHeight;
    const coupletGap = multi ? (nastaliq ? 42 : 30) : 0;
    const poetGap = multi ? Math.round(look.poetGap * 0.7) : look.poetGap;
    const maxWidth = multi ? Math.min(look.contentWidth, look.maxWidth + 20) : look.maxWidth;
    const minSize = nastaliq ? 32 : 36;

    function measureSizes(sizeCap) {
      if (look.fill) {
        return lines.map(line => fitSize(ctx, line, look.verseFamily, look.verseWeight, sizeCap, maxWidth));
      }
      let longest = '';
      let longestWidth = 0;
      lines.forEach(line => {
        setFont(ctx, look.verseWeight, 100, look.verseFamily);
        const width = metrics(ctx, line).width;
        if (width >= longestWidth) {
          longestWidth = width;
          longest = line;
        }
      });
      const size = lines.length
        ? fitSize(ctx, longest, look.verseFamily, look.verseWeight, sizeCap, maxWidth)
        : sizeCap;
      return lines.map(() => size);
    }

    function blockHeight(sizes) {
      let height = 0;
      sizes.forEach((size, i) => {
        height += size * lineRatio;
        if (multi && i === 1) height += coupletGap;
      });
      return height + (lines.length ? poetGap : 0) + look.poetSize * 1.6;
    }

    let sizeCap = maxSize;
    let sizes = measureSizes(sizeCap);
    const floor = poemFloor(look);
    const ceiling = multi ? (look.multiTop || 560) : 0;
    const bandBottom = multi && look.poem.mode === 'bottom' ? (look.multiBottom || look.poem.bottom) : floor;
    while (multi && blockHeight(sizes) > bandBottom - ceiling && sizeCap > minSize) {
      sizeCap -= 1;
      sizes = measureSizes(sizeCap);
    }

    const verseHeights = sizes.map(size => size * lineRatio);
    const poetHeight = look.poetSize * 1.6;
    const poemHeight = blockHeight(sizes);

    let top;
    if (!multi && look.poem.mode === 'top') top = look.poem.top;
    else if (!multi && look.poem.mode === 'bottom') top = look.poem.bottom - poemHeight;
    else if (!multi) top = look.poem.top + (look.poem.height - poemHeight) / 2;
    else if (look.poem.mode === 'bottom') top = (look.multiBottom || look.poem.bottom) - poemHeight;
    else top = ceiling + Math.max(0, (floor - ceiling - poemHeight) / 2);

    if (multi && look.poem.mode === 'bottom' && top < ceiling) top = ceiling;
    if (multi && top + poemHeight > floor) top = Math.max(ceiling || 180, floor - poemHeight);

    let y = top;
    lines.forEach((line, i) => {
      setFont(ctx, look.verseWeight, sizes[i], look.verseFamily);
      ctx.fillStyle = i % 2 === 0 ? look.verse1 : look.verse2;
      drawLine(ctx, line, look.x, y, verseHeights[i], look.align);
      y += verseHeights[i];
      if (multi && i === 1) y += coupletGap;
    });

    if (lines.length) y += poetGap;
    setFont(ctx, look.poetWeight, look.poetSize, look.poetFamily);
    ctx.fillStyle = look.poetColor;
    drawLine(ctx, poetName || '', look.x, y, poetHeight, look.align);
  }

  function drawMeta(ctx, look, mood, place, whenLabel, username) {
    const chips = [];
    if (mood) chips.push({ text: String(mood), icon: 'moon' });
    if (place) chips.push({ text: String(place), icon: 'pin', place: true });

    const hasChips = chips.length > 0;
    // Mockup line boxes: chip 73.8, time 51.2, URL paragraph 55.2.
    // The URL row is taller than 51 because the mono font expands the CSS line box.
    const chipsH = hasChips ? 73.8 : 0;
    const chipsGap = hasChips ? 18 : 0;
    const timeH = 51.2;
    const urlH = 55.2;
    // Keep chips and the date where they were. The URL used to sit under them.
    const metaH = chipsH + chipsGap + timeH + 40 + urlH;
    const metaTop = look.metaBottom - metaH;
    const timeTop = metaTop + chipsH + chipsGap;

    if (hasChips) {
      setFont(ctx, 600, 34, 'HaalRavi');
      ctx.direction = 'rtl';
      let moodW = 0;
      if (mood) moodW = chipWidth(ctx, String(mood));
      if (place) {
        const used = mood ? moodW + 16 : 0;
        const maxChip = look.contentWidth - used;
        const maxText = Math.max(24, maxChip - 28 - 36 - 12 - 28);
        chips[chips.length - 1].text = shortenPlace(ctx, place, maxText);
      }

      const widths = chips.map(chip => chipWidth(ctx, chip.text));
      const total = widths.reduce((sum, w) => sum + w, 0) + 16 * (chips.length - 1);
      let right = look.align === 'center' ? look.x + total / 2 : look.x;
      chips.forEach((chip, i) => {
        drawChip(ctx, look, chip.text, chip.icon, right, metaTop);
        right -= widths[i] + 16;
      });
    }

    ctx.fillStyle = look.metaColor;
    ctx.direction = 'rtl';
    ctx.textBaseline = 'alphabetic';
    setFont(ctx, look.timeWeight, 32, 'HaalRavi');
    drawLine(ctx, whenLabel || '', look.x, timeTop, timeH, look.align);

    const url = username ? 'heyraan.com/' + username : 'heyraan.com';
    const urlTop = look.urlBottom - urlH;
    ctx.direction = 'ltr';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    setFont(ctx, 400, 32, MONO);
    const urlBox = metrics(ctx, url);
    ctx.fillText(url, look.urlX, baselineFor(urlTop, urlH, urlBox));
  }

  function periodWord(hour) {
    if (hour >= 3 && hour < 5) return 'سحر';
    if (hour >= 5 && hour < 11) return 'صبح';
    if (hour >= 11 && hour < 14) return 'ظهر';
    if (hour >= 14 && hour < 17) return 'بعدازظهر';
    if (hour >= 17 && hour < 20) return 'غروب';
    if (hour >= 20 && hour < 23) return 'شب';
    return 'نیمه‌شب';
  }

  function formatWhen(date) {
    const when = date instanceof Date ? date : new Date(date);
    const parts = new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
      weekday: 'long',
      day: 'numeric',
      month: 'long'
    }).formatToParts(when);
    const get = type => (parts.find(part => part.type === type) || {}).value || '';
    return get('weekday') + '، ' + periodWord(when.getHours()) + '، ' + get('day') + ' ' + get('month');
  }

  async function render(canvas, data, styleId, scale) {
    const look = LOOK[styleId] || LOOK.noghte;
    const id = LOOK[styleId] ? styleId : 'noghte';
    const s = scale == null ? 1 : Number(scale);
    await ensureReady();
    const bg = await loadBackground(id);

    canvas.width = Math.round(WIDTH * s);
    canvas.height = Math.round(HEIGHT * s);
    const ctx = canvas.getContext('2d');
    ctx.setTransform(s, 0, 0, s, 0, 0);
    ctx.clearRect(0, 0, WIDTH, HEIGHT);
    ctx.drawImage(bg, 0, 0, WIDTH, HEIGHT);

    const payload = data || {};
    drawPoem(ctx, look, payload.verses || [], payload.poetName || '');
    drawMeta(ctx, look, payload.mood || '', payload.place || '', payload.whenLabel || '', payload.username || '');
  }

  window.HaalCard = {
    STYLES,
    MOODS,
    formatWhen,
    render
  };
})();
