(function () {
  const STYLE_KEY = 'haal_card_style';
  const FILE_NAME = 'heyraan-haal.png';
  const sheet = document.getElementById('haal-composer');
  if (!sheet || !window.HaalCard) return;

  const canvas = document.getElementById('haal-composer-canvas');
  const image = document.getElementById('haal-composer-image');
  const saveHint = document.getElementById('haal-composer-save-hint');
  const placeInput = document.getElementById('haal-composer-place');
  const shareBtn = document.getElementById('haal-composer-share');
  const downloadBtn = document.getElementById('haal-composer-download');
  const slides = Array.from(sheet.querySelectorAll('[data-haal-style]'));
  const dots = Array.from(sheet.querySelectorAll('[data-haal-dot]'));
  const moodButtons = Array.from(sheet.querySelectorAll('[data-haal-mood]'));
  const panel = sheet.querySelector('.haal-composer__panel');
  const track = sheet.querySelector('[data-haal-track]');
  const carousel = sheet.querySelector('.haal-composer__carousel');

  const state = {
    open: false,
    couplet: null,
    styleId: 'noghte',
    mood: '',
    place: '',
    whenLabel: '',
    renderId: 0,
    previewId: 0,
    file: null,
    objectUrl: '',
    lastFocus: null,
    scrollY: 0,
    ignoreScroll: false,
    previewTimer: 0,
    closeTimer: 0,
    cacheKey: ''
  };

  function prefersReducedMotion() {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  function trackEvent(name) {
    if (typeof window.clarity === 'function') {
      window.clarity('event', name);
    }
  }

  function isInAppBrowser() {
    return /Instagram|Telegram/i.test(navigator.userAgent || '');
  }

  function storedStyle() {
    try {
      const value = localStorage.getItem(STYLE_KEY);
      if (window.HaalCard.STYLES.some(style => style.id === value)) return value;
    } catch (err) {}
    return 'noghte';
  }

  function saveStyle(styleId) {
    try {
      localStorage.setItem(STYLE_KEY, styleId);
    } catch (err) {}
  }

  function username() {
    const auth = window.AUTH || {};
    return auth.hasUsername && auth.username ? auth.username : '';
  }

  function setBusy(busy) {
    shareBtn.disabled = busy;
    downloadBtn.disabled = busy;
  }

  function clearPrepared() {
    state.file = null;
    if (state.objectUrl) {
      URL.revokeObjectURL(state.objectUrl);
      state.objectUrl = '';
    }
    image.removeAttribute('src');
    image.hidden = true;
    saveHint.hidden = true;
    setBusy(true);
  }

  function syncControls() {
    slides.forEach(btn => {
      btn.setAttribute('aria-pressed', btn.dataset.haalStyle === state.styleId ? 'true' : 'false');
    });
    dots.forEach(btn => {
      btn.setAttribute('aria-pressed', btn.dataset.haalDot === state.styleId ? 'true' : 'false');
    });
    moodButtons.forEach(btn => {
      btn.setAttribute('aria-pressed', btn.dataset.haalMood === state.mood ? 'true' : 'false');
    });
  }

  function cardData() {
    const verses = (state.couplet && state.couplet.verses) || [];
    return {
      verses: verses,
      poetName: (state.couplet && state.couplet.poetName) || '',
      mood: state.mood,
      place: state.place,
      whenLabel: state.whenLabel,
      username: username()
    };
  }

  function previewScale(slideCanvas) {
    const cssWidth = slideCanvas.clientWidth || 150;
    const pixels = cssWidth * Math.min(window.devicePixelRatio || 1, 2);
    return Math.max(0.22, Math.min(0.4, pixels / 1080));
  }

  function slideFor(styleId) {
    return slides.find(slide => slide.dataset.haalStyle === styleId);
  }

  function layoutCarousel() {
    const cardH = Math.max(96, carousel.clientHeight);
    let cardW = Math.round(cardH * 9 / 16);
    const available = carousel.clientWidth - 76;
    const maxW = Math.floor((available - 10) / 1.1);
    if (maxW > 0) cardW = Math.min(cardW, maxW);
    carousel.style.setProperty('--haal-card-w', cardW + 'px');
  }

  function scrollToStyle(styleId, smooth) {
    const slide = slideFor(styleId);
    if (!slide) return;
    const ids = window.HaalCard.STYLES.map(style => style.id);
    const isLast = styleId === ids[ids.length - 1];
    state.ignoreScroll = true;
    const trackBox = track.getBoundingClientRect();
    const slideBox = slide.getBoundingClientRect();
    const rtl = getComputedStyle(track).direction === 'rtl';
    let delta;
    if (isLast) {
      delta = rtl ? slideBox.left - trackBox.left : slideBox.right - trackBox.right;
    } else {
      delta = rtl ? slideBox.right - trackBox.right : slideBox.left - trackBox.left;
    }
    track.scrollBy({ left: delta, behavior: smooth ? 'smooth' : 'auto' });
    window.setTimeout(() => {
      state.ignoreScroll = false;
    }, smooth ? 400 : 80);
  }

  function prepareFile(renderId) {
    canvas.toBlob(blob => {
      if (renderId !== state.renderId || !blob) return;
      const file = new File([blob], FILE_NAME, { type: 'image/png' });
      state.file = file;
      if (state.objectUrl) URL.revokeObjectURL(state.objectUrl);
      state.objectUrl = URL.createObjectURL(blob);
      if (isInAppBrowser()) {
        const slide = slideFor(state.styleId);
        if (slide && image.parentElement !== slide) {
          slide.insertBefore(image, slide.firstChild);
        }
        slides.forEach(item => {
          const itemCanvas = item.querySelector('canvas');
          if (itemCanvas) itemCanvas.hidden = item === slide;
        });
        image.src = state.objectUrl;
        image.hidden = false;
        saveHint.hidden = false;
      }
      setBusy(false);
    }, 'image/png');
  }

  function renderExport() {
    const renderId = ++state.renderId;
    clearPrepared();
    window.HaalCard.render(canvas, cardData(), state.styleId, 1)
      .then(() => {
        if (renderId !== state.renderId) return;
        prepareFile(renderId);
      })
      .catch(err => {
        if (renderId !== state.renderId) return;
        console.error(err);
      });
  }

  function previewOrder() {
    const ids = window.HaalCard.STYLES.map(style => style.id);
    const index = Math.max(0, ids.indexOf(state.styleId));
    return ids.slice(index).concat(ids.slice(0, index));
  }

  function renderPreviews() {
    const previewId = ++state.previewId;
    const data = cardData();
    const key = [state.mood, state.place, state.whenLabel, data.poetName, (data.verses || []).join('|')].join('::');
    const force = key !== state.cacheKey;
    state.cacheKey = key;

    previewOrder().reduce((chain, styleId) => {
      return chain.then(() => {
        if (previewId !== state.previewId) return;
        const slide = slideFor(styleId);
        const slideCanvas = slide && slide.querySelector('canvas');
        if (!slideCanvas) return;
        if (!force && slideCanvas.dataset.ready === '1') return;
        slideCanvas.hidden = false;
        return window.HaalCard.render(slideCanvas, data, styleId, previewScale(slideCanvas)).then(() => {
          if (previewId !== state.previewId) return;
          slideCanvas.dataset.ready = '1';
        });
      });
    }, Promise.resolve()).catch(err => {
      if (previewId !== state.previewId) return;
      console.error(err);
    });
  }

  function schedulePreviews() {
    window.clearTimeout(state.previewTimer);
    state.previewTimer = window.setTimeout(() => {
      slides.forEach(slide => {
        const slideCanvas = slide.querySelector('canvas');
        if (slideCanvas) slideCanvas.dataset.ready = '0';
      });
      renderPreviews();
    }, 120);
  }

  function setStyle(styleId, scroll) {
    if (!window.HaalCard.STYLES.some(style => style.id === styleId)) return;
    const changed = state.styleId !== styleId;
    state.styleId = styleId;
    saveStyle(styleId);
    syncControls();
    if (scroll) scrollToStyle(styleId, true);
    if (changed) renderExport();
  }

  function stepStyle(delta) {
    const ids = window.HaalCard.STYLES.map(style => style.id);
    const index = Math.max(0, ids.indexOf(state.styleId));
    const next = ids[(index + delta + ids.length) % ids.length];
    setStyle(next, true);
  }

  function nearestStyle() {
    const trackBox = track.getBoundingClientRect();
    let best = state.styleId;
    let bestVisible = -1;
    slides.forEach(slide => {
      const box = slide.getBoundingClientRect();
      const visible = Math.max(0, Math.min(box.right, trackBox.right) - Math.max(box.left, trackBox.left));
      if (visible > bestVisible) {
        bestVisible = visible;
        best = slide.dataset.haalStyle;
      }
    });
    return best;
  }

  function downloadFile() {
    if (!state.file) return;
    const link = document.createElement('a');
    link.href = state.objectUrl || URL.createObjectURL(state.file);
    link.download = FILE_NAME;
    link.click();
    trackEvent('haal_card_downloaded');
  }

  function syncViewport() {
    if (!state.open) return;
    const vv = window.visualViewport;
    if (!vv) {
      sheet.style.height = '';
      sheet.style.top = '';
      return;
    }
    sheet.style.top = vv.offsetTop + 'px';
    sheet.style.height = vv.height + 'px';
    if (state.open) layoutCarousel();
  }

  function focusables() {
    return Array.from(
      panel.querySelectorAll('button:not([disabled]), input:not([disabled])')
    ).filter(el => el.offsetParent !== null || el === placeInput);
  }

  function open(coupletData, trigger) {
    if (!coupletData) return;
    state.couplet = coupletData;
    state.styleId = storedStyle();
    state.mood = '';
    state.place = '';
    state.whenLabel = window.HaalCard.formatWhen(new Date());
    state.lastFocus = trigger || document.activeElement;
    state.cacheKey = '';
    placeInput.value = '';
    syncControls();

    slides.forEach(slide => {
      const slideCanvas = slide.querySelector('canvas');
      if (slideCanvas) {
        slideCanvas.hidden = false;
        slideCanvas.dataset.ready = '0';
      }
    });
    image.hidden = true;
    saveHint.hidden = true;

    window.clearTimeout(state.closeTimer);
    sheet.hidden = false;
    sheet.setAttribute('aria-hidden', 'false');
    sheet.classList.remove('haal-composer--open');
    state.scrollY = window.scrollY;
    document.documentElement.classList.add('haal-composer-open');
    document.body.classList.add('haal-composer-open');
    document.body.style.top = '-' + state.scrollY + 'px';
    state.open = true;
    syncViewport();
    trackEvent('haal_card_opened');
    renderPreviews();
    renderExport();
    void sheet.offsetWidth;
    sheet.classList.add('haal-composer--open');
    window.requestAnimationFrame(() => {
      layoutCarousel();
      window.requestAnimationFrame(() => {
        layoutCarousel();
        scrollToStyle(state.styleId, false);
      });
    });
    const closeBtn = sheet.querySelector('.haal-composer__close');
    if (closeBtn) closeBtn.focus();
  }

  function finishClose() {
    sheet.hidden = true;
    sheet.style.height = '';
    sheet.style.top = '';
    document.documentElement.classList.remove('haal-composer-open');
    document.body.classList.remove('haal-composer-open');
    document.body.style.top = '';
    window.scrollTo(0, state.scrollY || 0);
    clearPrepared();
    const back = state.lastFocus;
    state.lastFocus = null;
    if (back && typeof back.focus === 'function') back.focus();
  }

  function close() {
    if (!state.open) return;
    state.open = false;
    state.renderId += 1;
    state.previewId += 1;
    window.clearTimeout(state.previewTimer);
    window.clearTimeout(state.closeTimer);
    sheet.classList.remove('haal-composer--open');
    sheet.setAttribute('aria-hidden', 'true');
    state.closeTimer = window.setTimeout(finishClose, prefersReducedMotion() ? 0 : 240);
  }

  slides.forEach(btn => {
    btn.addEventListener('click', () => setStyle(btn.dataset.haalStyle, true));
  });

  dots.forEach(btn => {
    btn.addEventListener('click', () => setStyle(btn.dataset.haalDot, true));
  });

  sheet.querySelectorAll('[data-haal-step]').forEach(btn => {
    btn.addEventListener('click', () => stepStyle(Number(btn.dataset.haalStep)));
  });

  moodButtons.forEach(btn => {
    btn.addEventListener('click', () => {
      const mood = btn.dataset.haalMood;
      state.mood = state.mood === mood ? '' : mood;
      syncControls();
      schedulePreviews();
      renderExport();
    });
  });

  placeInput.addEventListener('input', () => {
    state.place = placeInput.value.slice(0, 30);
    if (placeInput.value !== state.place) placeInput.value = state.place;
    schedulePreviews();
    window.clearTimeout(placeInput._haalTimer);
    placeInput._haalTimer = window.setTimeout(renderExport, 180);
  });

  placeInput.addEventListener('focus', () => {
    window.setTimeout(() => {
      placeInput.scrollIntoView({ block: 'center', inline: 'nearest' });
    }, 250);
  });

  shareBtn.addEventListener('click', () => {
    const file = state.file;
    if (!file) return;
    const payload = { files: [file] };
    if (navigator.share && (!navigator.canShare || navigator.canShare(payload))) {
      navigator.share(payload).then(() => {
        trackEvent('haal_card_shared');
      }).catch(err => {
        if (err && err.name === 'AbortError') return;
        downloadFile();
      });
      return;
    }
    downloadFile();
  });

  downloadBtn.addEventListener('click', () => {
    downloadFile();
  });

  sheet.querySelectorAll('[data-haal-close]').forEach(node => {
    node.addEventListener('click', close);
  });

  let scrollTimer = 0;
  track.addEventListener('scroll', () => {
    if (!state.open || state.ignoreScroll) return;
    window.clearTimeout(scrollTimer);
    scrollTimer = window.setTimeout(() => {
      const next = nearestStyle();
      if (next && next !== state.styleId) setStyle(next, false);
    }, 80);
  }, { passive: true });

  document.addEventListener('keydown', event => {
    if (!state.open) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      close();
      return;
    }
    if (event.key !== 'Tab') return;
    const items = focusables();
    if (!items.length) return;
    const first = items[0];
    const last = items[items.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  });

  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', syncViewport);
    window.visualViewport.addEventListener('scroll', syncViewport);
  }
  window.addEventListener('resize', syncViewport);

  window.HaalComposer = { open: open, close: close };
})();
