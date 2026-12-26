(function () {
  const DEFAULT_STYLE = 'noghte';
  const FILE_NAME = 'heyraan-haal.png';
  const sheet = document.getElementById('haal-composer');
  if (!sheet || !window.HaalCard) return;
  if (!document.getElementById('haal-composer-action')) return;

  const canvas = document.getElementById('haal-composer-canvas');
  const image = document.getElementById('haal-composer-image');
  const saveHint = document.getElementById('haal-composer-save-hint');
  const placeInput = document.getElementById('haal-composer-place');
  const actionBtn = document.getElementById('haal-composer-action');
  const actionLabel = actionBtn && actionBtn.querySelector('span');
  const shareIcon = actionBtn && actionBtn.querySelector('.haal-composer__icon--share');
  const downloadIcon = actionBtn && actionBtn.querySelector('.haal-composer__icon--download');
  const slides = Array.from(sheet.querySelectorAll('[data-haal-style]'));
  const dots = Array.from(sheet.querySelectorAll('[data-haal-dot]'));
  const moodButtons = Array.from(sheet.querySelectorAll('[data-haal-mood]'));
  const panel = sheet.querySelector('.haal-composer__panel');
  const track = sheet.querySelector('[data-haal-track]');
  const carousel = sheet.querySelector('.haal-composer__carousel');
  const DRAG_SLOP = 8;
  const CLOSE_DISTANCE_RATIO = 0.22;
  const CLOSE_VELOCITY = 0.55;
  const drag = {
    pointerId: null,
    startX: 0,
    startY: 0,
    lastY: 0,
    lastT: 0,
    dy: 0,
    velocity: 0,
    decided: false,
    active: false,
    suppressClick: false
  };

  const state = {
    open: false,
    couplet: null,
    styleId: DEFAULT_STYLE,
    mood: '',
    place: '',
    whenLabel: '',
    renderId: 0,
    fileRenderId: 0,
    previewId: 0,
    file: null,
    objectUrl: '',
    exportPending: false,
    exportWaiters: [],
    actionBusy: false,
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

  function username() {
    const auth = window.AUTH || {};
    return auth.hasUsername && auth.username ? auth.username : '';
  }

  function setBusy(busy) {
    actionBtn.disabled = busy;
  }

  function setExportPending(pending) {
    state.exportPending = pending;
    actionBtn.setAttribute('aria-busy', pending ? 'true' : 'false');
  }

  function exportIsCurrent() {
    return !!(state.file && state.fileRenderId === state.renderId && !state.exportPending);
  }

  function settleExportWaiters() {
    const waiters = state.exportWaiters.splice(0);
    const file = exportIsCurrent() ? state.file : null;
    waiters.forEach(resolve => resolve(file));
  }

  function flushPlaceRender() {
    if (!placeInput._haalTimer) return;
    window.clearTimeout(placeInput._haalTimer);
    placeInput._haalTimer = 0;
    renderExport();
  }

  function waitForCurrentExport() {
    flushPlaceRender();
    if (exportIsCurrent()) return Promise.resolve(state.file);
    if (!state.exportPending) renderExport();
    return new Promise(resolve => {
      state.exportWaiters.push(resolve);
    });
  }

  function canShareFile(file) {
    if (!file || typeof navigator.share !== 'function') return false;
    const payload = { files: [file] };
    if (typeof navigator.canShare !== 'function') return true;
    try {
      return navigator.canShare(payload);
    } catch (err) {
      return false;
    }
  }

  function probePngFile() {
    const binary = atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==');
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return new File([bytes], FILE_NAME, { type: 'image/png' });
  }

  function syncActionButton(file) {
    const share = canShareFile(file || probePngFile());
    if (actionLabel) actionLabel.textContent = share ? 'اشتراک‌گذاری' : 'دانلود';
    if (shareIcon) shareIcon.hidden = !share;
    if (downloadIcon) downloadIcon.hidden = share;
  }

  function clearPrepared() {
    state.file = null;
    state.fileRenderId = 0;
    setExportPending(false);
    if (state.objectUrl) {
      URL.revokeObjectURL(state.objectUrl);
      state.objectUrl = '';
    }
    image.removeAttribute('src');
    image.hidden = true;
    saveHint.hidden = true;
    setBusy(true);
    settleExportWaiters();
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

  function previewPixelWidth(slideCanvas) {
    const cssWidth = Math.max(1, slideCanvas.clientWidth || 1);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    return Math.max(1, Math.round(cssWidth * dpr));
  }

  function previewScale(slideCanvas) {
    return Math.min(1, previewPixelWidth(slideCanvas) / 1080);
  }

  function previewsNeedResize() {
    const slide = slideFor(state.styleId) || slides[0];
    const slideCanvas = slide && slide.querySelector('canvas');
    if (!slideCanvas || !slideCanvas.clientWidth) return false;
    return Math.abs(slideCanvas.width - previewPixelWidth(slideCanvas)) > 2;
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
    if (state.open && previewsNeedResize()) schedulePreviews();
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
    if (Math.abs(delta) < 1) {
      state.ignoreScroll = false;
      return;
    }
    track.scrollTo({
      left: track.scrollLeft + delta,
      behavior: smooth ? 'smooth' : 'auto'
    });
    window.setTimeout(() => {
      state.ignoreScroll = false;
    }, smooth ? 400 : 80);
  }

  function prepareFile(renderId) {
    canvas.toBlob(blob => {
      if (renderId !== state.renderId) return;
      if (!blob) {
        setExportPending(false);
        if (!state.file) setBusy(true);
        settleExportWaiters();
        return;
      }
      const file = new File([blob], FILE_NAME, { type: 'image/png' });
      state.file = file;
      state.fileRenderId = renderId;
      if (state.objectUrl) URL.revokeObjectURL(state.objectUrl);
      state.objectUrl = URL.createObjectURL(blob);
      if (isInAppBrowser()) {
        const slide = slideFor(state.styleId);
        const thumb = slide && (slide.querySelector('.haal-composer__thumb') || slide);
        if (thumb && image.parentElement !== thumb) {
          thumb.insertBefore(image, thumb.firstChild);
        }
        slides.forEach(item => {
          const itemCanvas = item.querySelector('canvas');
          if (itemCanvas) itemCanvas.hidden = item === slide;
        });
        image.src = state.objectUrl;
        image.hidden = false;
        saveHint.hidden = false;
      }
      syncActionButton(state.file);
      setExportPending(false);
      setBusy(false);
      settleExportWaiters();
    }, 'image/png');
  }

  function renderExport() {
    const renderId = ++state.renderId;
    setExportPending(true);
    if (!state.file) setBusy(true);
    window.HaalCard.render(canvas, cardData(), state.styleId, 1)
      .then(() => {
        if (renderId !== state.renderId) return;
        prepareFile(renderId);
      })
      .catch(err => {
        if (renderId !== state.renderId) return;
        console.error(err);
        setExportPending(false);
        if (!state.file) setBusy(true);
        settleExportWaiters();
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

  function resetComposer() {
    state.styleId = DEFAULT_STYLE;
    state.mood = '';
    state.place = '';
    state.whenLabel = window.HaalCard.formatWhen(new Date());
    state.cacheKey = '';
    placeInput.value = '';
    if (document.activeElement === placeInput) placeInput.blur();
    const moods = sheet.querySelector('.haal-composer__moods');
    if (moods) moods.scrollLeft = 0;
    syncControls();
  }

  function open(coupletData, trigger) {
    if (!coupletData) return;
    state.couplet = coupletData;
    resetComposer();
    state.lastFocus = trigger || document.activeElement;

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
    resetSheetMotion();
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
    resetSheetMotion();
    resetComposer();
    document.documentElement.classList.remove('haal-composer-open');
    document.body.classList.remove('haal-composer-open');
    document.body.style.top = '';
    window.scrollTo(0, state.scrollY || 0);
    clearPrepared();
    const back = state.lastFocus;
    state.lastFocus = null;
    if (back && typeof back.focus === 'function') back.focus();
  }

  function resetSheetMotion() {
    drag.pointerId = null;
    drag.decided = false;
    drag.active = false;
    drag.dy = 0;
    drag.velocity = 0;
    sheet.classList.remove('haal-composer--dragging');
    sheet.style.removeProperty('--haal-sheet-y');
    sheet.style.removeProperty('--haal-backdrop-opacity');
  }

  function setSheetDrag(dy) {
    const offset = Math.max(0, dy);
    const height = Math.max(panel.offsetHeight, 1);
    sheet.style.setProperty('--haal-sheet-y', offset + 'px');
    sheet.style.setProperty('--haal-backdrop-opacity', String(Math.max(0, 1 - offset / height)));
  }

  function close(options) {
    if (!state.open) return;
    const fromDrag = !!(options && options.fromDrag);
    state.open = false;
    state.renderId += 1;
    state.previewId += 1;
    settleExportWaiters();
    window.clearTimeout(state.previewTimer);
    window.clearTimeout(state.closeTimer);
    drag.pointerId = null;
    drag.active = false;
    drag.decided = false;
    if (fromDrag && !prefersReducedMotion()) {
      sheet.classList.remove('haal-composer--dragging');
      sheet.style.setProperty('--haal-sheet-y', panel.offsetHeight + 'px');
      sheet.style.setProperty('--haal-backdrop-opacity', '0');
    } else {
      resetSheetMotion();
    }
    sheet.classList.remove('haal-composer--open');
    sheet.setAttribute('aria-hidden', 'true');
    state.closeTimer = window.setTimeout(finishClose, prefersReducedMotion() ? 0 : 240);
  }

  function snapSheetBack() {
    sheet.classList.remove('haal-composer--dragging');
    sheet.style.removeProperty('--haal-sheet-y');
    sheet.style.removeProperty('--haal-backdrop-opacity');
    drag.active = false;
    drag.decided = false;
    drag.pointerId = null;
  }

  function canStartSheetDrag(target) {
    return !(target && target.closest('input, textarea, select, [contenteditable="true"]'));
  }

  function onSheetPointerDown(event) {
    if (!state.open || event.button !== 0 || !canStartSheetDrag(event.target)) return;
    drag.pointerId = event.pointerId;
    drag.startX = event.clientX;
    drag.startY = event.clientY;
    drag.lastY = event.clientY;
    drag.lastT = event.timeStamp;
    drag.dy = 0;
    drag.velocity = 0;
    drag.decided = false;
    drag.active = false;
  }

  function onSheetPointerMove(event) {
    if (drag.pointerId !== event.pointerId || !state.open) return;
    const dx = event.clientX - drag.startX;
    const dy = event.clientY - drag.startY;
    if (!drag.decided) {
      if (Math.abs(dx) < DRAG_SLOP && Math.abs(dy) < DRAG_SLOP) return;
      drag.decided = true;
      if (!(dy > 0 && dy > Math.abs(dx))) {
        drag.pointerId = null;
        return;
      }
      drag.active = true;
      drag.suppressClick = true;
      sheet.classList.add('haal-composer--dragging');
      if (panel.setPointerCapture) panel.setPointerCapture(event.pointerId);
    }
    if (!drag.active) return;
    event.preventDefault();
    const dt = Math.max(1, event.timeStamp - drag.lastT);
    drag.velocity = (event.clientY - drag.lastY) / dt;
    drag.lastY = event.clientY;
    drag.lastT = event.timeStamp;
    drag.dy = dy;
    setSheetDrag(dy);
  }

  function onSheetPointerUp(event) {
    if (drag.pointerId !== event.pointerId) return;
    const dragged = drag.active;
    const dy = drag.dy;
    let velocity = drag.velocity;
    if (event.timeStamp - drag.lastT > 80) velocity = 0;
    drag.pointerId = null;
    drag.active = false;
    drag.decided = false;
    if (panel.releasePointerCapture && panel.hasPointerCapture && panel.hasPointerCapture(event.pointerId)) {
      panel.releasePointerCapture(event.pointerId);
    }
    if (!dragged) return;
    const threshold = Math.max(96, panel.offsetHeight * CLOSE_DISTANCE_RATIO);
    if (dy >= threshold || velocity >= CLOSE_VELOCITY) {
      close({ fromDrag: true });
      return;
    }
    snapSheetBack();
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

  actionBtn.addEventListener('click', async () => {
    if (state.actionBusy || actionBtn.disabled) return;
    state.actionBusy = true;
    try {
      const file = await waitForCurrentExport();
      if (!file || !state.open) return;
      if (canShareFile(file)) {
        try {
          await navigator.share({ files: [file] });
          trackEvent('haal_card_shared');
        } catch (err) {
          if (err && err.name === 'AbortError') return;
          downloadFile();
        }
        return;
      }
      downloadFile();
    } finally {
      state.actionBusy = false;
    }
  });

  syncActionButton();

  sheet.querySelectorAll('[data-haal-close]').forEach(node => {
    node.addEventListener('click', close);
  });

  panel.addEventListener('pointerdown', onSheetPointerDown);
  panel.addEventListener('pointermove', onSheetPointerMove, { passive: false });
  panel.addEventListener('pointerup', onSheetPointerUp);
  panel.addEventListener('pointercancel', onSheetPointerUp);
  panel.addEventListener('click', event => {
    if (!drag.suppressClick) return;
    event.preventDefault();
    event.stopPropagation();
    drag.suppressClick = false;
  }, true);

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
      event.stopImmediatePropagation();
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
