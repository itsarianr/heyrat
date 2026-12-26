/*
 * Heyran Client Bundle
 * - Theme & color picker
 * - Favorites management
 * - Screenshot selection
 */
(function () {
  const COLORS = [
    { label: 'روشن', background: '#ffffff', text: '#000000' },
    { label: 'تاریک', background: '#121212', text: '#e6e6e6' },
    { label: 'کاغذی', background: '#f7f3e9', text: '#2b2118' }
  ];

  const THEME_KEY = 'heyrat_theme';
  const POEM_DATA = window.POEM_DATA || null;
  const AUTH = window.AUTH || { isAuthenticated: false, hasDisplayName: false };

  function getStoredTheme() {
    try {
      const stored = localStorage.getItem(THEME_KEY);
      if (!stored) return COLORS[0];
      const parsed = JSON.parse(stored);
      const match = parsed && COLORS.find(color => color.background === parsed.background);
      return match || COLORS[0];
    } catch (err) {
      return COLORS[0];
    }
  }

  function saveTheme(theme) {
    localStorage.setItem(THEME_KEY, JSON.stringify(theme));
  }

  // Decides if a hex background is dark. CSS uses this to pick accent values.
  function isDarkColor(hex) {
    const match = /^#?([0-9a-f]{6})$/i.exec(hex || '');
    if (!match) return false;
    const n = parseInt(match[1], 16);
    const r = (n >> 16) & 255;
    const g = (n >> 8) & 255;
    const b = n & 255;
    return (0.299 * r + 0.587 * g + 0.114 * b) < 128;
  }

  function applyTheme(theme) {
    const root = document.documentElement;
    root.style.setProperty('--theme-bg', theme.background);
    root.style.setProperty('--theme-text', theme.text);
    root.dataset.mode = isDarkColor(theme.background) ? 'dark' : 'light';
    if (document.body) {
      document.body.style.backgroundColor = theme.background;
      document.body.style.color = theme.text;
    }
  }

  // Apply immediately to avoid flash
  applyTheme(getStoredTheme());

  function initTheme() {
    applyTheme(getStoredTheme());
  }

  function buildColorOptions(colors, currentTheme) {
    return colors.map((color, index) => {
      const isActive = color.background === currentTheme.background;
      const borderColor = color.text === '#ffffff' ? 'rgba(255,255,255,0.3)' : 'rgba(0,0,0,0.2)';
      return `
        <button class="color-option ${isActive ? 'active' : ''}" data-index="${index}">
          <span class="color-circle" style="background-color: ${color.background}; border: 1px solid ${borderColor};"></span>
          <span class="color-label">${color.label}</span>
        </button>
      `;
    }).join('');
  }

  function initColorPicker() {
    const picker = document.getElementById('color-picker');
    const optionsContainer = document.getElementById('color-options');

    if (!picker || !optionsContainer) return;

    let pickerOpen = false;
    let closeTimer = null;
    const colors = COLORS.slice();
    const currentTheme = getStoredTheme();
    optionsContainer.innerHTML = buildColorOptions(colors, currentTheme);

    function clearHeaderPickerPlacement() {
      picker.classList.remove('color-picker--header');
      picker.style.top = '';
      picker.style.left = '';
      picker.style.right = '';
      picker.style.bottom = '';
    }

    function placeHeaderPicker() {
      const btn = document.getElementById('header-settings-btn');
      if (!btn) return;
      const rect = btn.getBoundingClientRect();
      const pickerWidth = picker.offsetWidth || 200;
      let left = rect.left;
      left = Math.min(left, window.innerWidth - pickerWidth - 12);
      left = Math.max(12, left);
      picker.style.top = Math.round(rect.bottom + 8) + 'px';
      picker.style.left = Math.round(left) + 'px';
      picker.style.right = 'auto';
      picker.style.bottom = 'auto';
    }

    function closePicker() {
      if (!pickerOpen) return;
      const fromHeader = picker.classList.contains('color-picker--header');
      pickerOpen = false;
      picker.classList.remove('color-picker--open');
      picker.setAttribute('aria-hidden', 'true');
      clearTimeout(closeTimer);
      closeTimer = setTimeout(() => {
        if (pickerOpen) return;
        picker.hidden = true;
        clearHeaderPickerPlacement();
        if (!fromHeader && window.PoemFab) {
          window.PoemFab.show();
        }
      }, 200);
    }

    function openPicker(origin) {
      const fromHeader = origin === 'header';
      clearTimeout(closeTimer);
      picker.hidden = false;
      picker.setAttribute('aria-hidden', 'false');
      picker.classList.toggle('color-picker--header', fromHeader);
      if (fromHeader) {
        placeHeaderPicker();
      } else {
        picker.style.top = '';
        picker.style.left = '';
        picker.style.right = '';
        picker.style.bottom = '';
        if (window.PoemFab) {
          window.PoemFab.hide();
        }
      }
      // Force a frame so the enter transition runs.
      void picker.offsetWidth;
      if (fromHeader) placeHeaderPicker();
      picker.classList.add('color-picker--open');
      pickerOpen = true;
    }

    function togglePicker() {
      if (pickerOpen) closePicker();
      else openPicker();
    }

    optionsContainer.addEventListener('click', (e) => {
      const option = e.target.closest('.color-option');
      if (!option) return;
      e.stopPropagation();
      const index = parseInt(option.dataset.index, 10);
      const selectedColor = colors[index];
      saveTheme(selectedColor);
      applyTheme(selectedColor);

      optionsContainer.querySelectorAll('.color-option').forEach(opt => opt.classList.remove('active'));
      option.classList.add('active');
      closePicker();
    });

    document.addEventListener('click', (e) => {
      if (!pickerOpen) return;
      if (picker.contains(e.target)) return;
      if (e.target.closest('[data-action="theme"]')) return;
      closePicker();
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && pickerOpen) closePicker();
    });

    window.addEventListener('resize', () => {
      if (pickerOpen && picker.classList.contains('color-picker--header')) {
        placeHeaderPicker();
      }
    });

    window.ColorPicker = {
      open: openPicker,
      close: closePicker,
      toggle: togglePicker
    };
  }

  function initHeaderSettingsMenu() {
    const btn = document.getElementById('header-settings-btn');
    const menu = document.getElementById('header-settings-menu');
    if (!btn || !menu) return;

    const backdrop = menu.querySelector('.header-settings-menu__backdrop');
    const themeItem = menu.querySelector('[data-action="theme"]');
    let isOpen = false;

    function openMenu() {
      if (window.ColorPicker) window.ColorPicker.close();
      isOpen = true;
      menu.classList.add('header-settings-menu--open');
      btn.setAttribute('aria-expanded', 'true');
      menu.setAttribute('aria-hidden', 'false');
    }

    function closeMenu() {
      if (!isOpen) return;
      isOpen = false;
      menu.classList.remove('header-settings-menu--open');
      btn.setAttribute('aria-expanded', 'false');
      menu.setAttribute('aria-hidden', 'true');
    }

    function toggleMenu() {
      if (isOpen) closeMenu();
      else openMenu();
    }

    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      btn.blur();
      toggleMenu();
    });

    if (backdrop) {
      backdrop.addEventListener('click', closeMenu);
    }

    if (themeItem) {
      themeItem.addEventListener('click', (e) => {
        e.stopPropagation();
        closeMenu();
        setTimeout(() => {
          if (window.ColorPicker) {
            window.ColorPicker.open('header');
          }
        }, 100);
      });
    }

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && isOpen) closeMenu();
    });

    document.addEventListener('click', (e) => {
      if (isOpen && !menu.contains(e.target) && !btn.contains(e.target)) {
        closeMenu();
      }
    });
  }

  const TOAST_AUTO_HIDE = 6500;

  function showToast(config) {
    const stack = document.getElementById('toast-stack');
    if (!stack || !config || !config.message) return;

    const toast = document.createElement('div');
    toast.className = 'toast';

    const messageEl = document.createElement('span');
    messageEl.className = 'toast__message';
    messageEl.textContent = config.message;
    toast.appendChild(messageEl);

    if (config.action && config.action.href && config.action.label) {
      const actionLink = document.createElement('a');
      actionLink.className = 'toast__action';
      actionLink.href = config.action.href;
      actionLink.textContent = config.action.label;
      toast.appendChild(actionLink);
    }

    stack.appendChild(toast);

    requestAnimationFrame(() => {
      toast.classList.add('toast--visible');
    });

    const hideAfter = config.action ? TOAST_AUTO_HIDE + 2000 : TOAST_AUTO_HIDE;

    setTimeout(() => {
      toast.classList.remove('toast--visible');
      setTimeout(() => {
        if (toast.parentElement) {
          toast.parentElement.removeChild(toast);
        }
      }, 320);
    }, hideAfter);
  }

  // ----- Favorites -----
  const FAVORITES_KEY = 'heyrat_favorites';
  const FAVORITES_SYNC_KEY = 'heyrat_favorites_imported_v1';

  function usesServerFavorites() {
    return Boolean(AUTH.isAuthenticated && AUTH.hasUsername);
  }

  function getFavorites() {
    const stored = localStorage.getItem(FAVORITES_KEY);
    if (!stored) return {};

    let parsed;
    try {
      parsed = JSON.parse(stored) || {};
    } catch (err) {
      return {};
    }

    let mutated = false;
    const next = {};

    Object.entries(parsed).forEach(([id, entry]) => {
      if (!entry) return;

      if (!entry.sectionId && entry.poemId) {
        entry.sectionId = entry.poemId;
        if (!entry.sectionTitle && entry.poemTitle) {
          entry.sectionTitle = entry.poemTitle;
        }
        delete entry.poemId;
        delete entry.poemTitle;
        mutated = true;
      }

      let poetId = entry.poetId;
      let sectionId = entry.sectionId;
      if (poetId === 'moulana') {
        poetId = 'moulavi';
        mutated = true;
      }
      if (typeof sectionId === 'string') {
        const sectionMatch = /^section(\d+)$/.exec(sectionId);
        if (sectionMatch) {
          sectionId = `sh${sectionMatch[1]}`;
          mutated = true;
        }
      }

      const coupletIndex = entry.coupletIndex;
      const newId =
        poetId && entry.bookId && sectionId != null && coupletIndex != null
          ? `${poetId}-${entry.bookId}-${sectionId}-${coupletIndex}`
          : id;
      if (newId !== id) mutated = true;

      next[newId] = Object.assign({}, entry, { poetId, sectionId });
    });

    if (mutated) {
      saveFavorites(next);
      return next;
    }

    return parsed;
  }

  function saveFavorites(favorites) {
    localStorage.setItem(FAVORITES_KEY, JSON.stringify(favorites));
  }

  function addFavorite(coupletId, coupletData) {
    const favorites = getFavorites();
    favorites[coupletId] = coupletData;
    saveFavorites(favorites);
    return favorites;
  }

  function removeFavorite(coupletId) {
    const favorites = getFavorites();
    delete favorites[coupletId];
    saveFavorites(favorites);
    return favorites;
  }

  function isFavorite(coupletId) {
    const favorites = getFavorites();
    return !!favorites[coupletId];
  }

  function toggleFavorite(coupletId, coupletData) {
    if (isFavorite(coupletId)) {
      removeFavorite(coupletId);
      return false;
    }
    addFavorite(coupletId, coupletData);
    return true;
  }

  async function apiToggleFavorite(coupletData, currentlyLiked) {
    const payload = {
      poetId: coupletData.poetId,
      bookId: coupletData.bookId,
      sectionId: coupletData.sectionId,
      coupletIndex: coupletData.coupletIndex,
      verses: coupletData.verses
    };

    const response = await fetch('/api/couplet-likes', {
      method: currentlyLiked ? 'DELETE' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify(payload)
    });

    if (response.status === 401 || response.status === 403) {
      const data = await response.json().catch(() => ({}));
      if (data.redirect) {
        window.location.href = data.redirect;
        return currentlyLiked;
      }
      window.location.href = '/auth/login';
      return currentlyLiked;
    }

    if (!response.ok) {
      throw new Error('toggle favorite failed');
    }

    const data = await response.json().catch(() => ({}));
    if (typeof data.liked === 'boolean') return data.liked;
    return !currentlyLiked;
  }

  async function apiSetMindCouplet(coupletData) {
    const response = await fetch('/api/mind-couplet', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({
        poetId: coupletData.poetId,
        bookId: coupletData.bookId,
        sectionId: coupletData.sectionId,
        coupletIndex: coupletData.coupletIndex,
        verses: coupletData.verses
      })
    });

    const data = await response.json().catch(() => ({}));

    if (response.status === 401 || response.status === 403) {
      window.location.href = data.redirect || '/auth/login';
      return null;
    }

    if (!response.ok) {
      const error = new Error(data.error || 'set mind couplet failed');
      error.status = response.status;
      error.payload = data;
      throw error;
    }

    return data;
  }

  async function setMindCoupletFromTreasure(coupletData) {
    if (!window.AUTH || !window.AUTH.isAuthenticated) {
      const next = encodeURIComponent('/favorites');
      window.location.href = `/auth/login?next=${next}`;
      return null;
    }
    if (!window.AUTH.hasUsername) {
      window.location.href = '/auth/username';
      return null;
    }

    try {
      const result = await apiSetMindCouplet(coupletData);
      if (!result) return null;
      if (result.unchanged) {
        showCoupletToast('این بیت همین حالا حال است.');
      } else {
        showCoupletToast('به عنوان حال تنظیم شد.');
      }
      return result;
    } catch (err) {
      showCoupletToast((err && err.message) || 'تنظیم نشد. دوباره تلاش کنید.');
      return null;
    }
  }

  let favoritesImportPromise = null;

  async function importLocalFavoritesIfNeeded() {
    if (!usesServerFavorites()) return null;
    if (localStorage.getItem(FAVORITES_SYNC_KEY) === '1') {
      return { already: true };
    }
    if (favoritesImportPromise) return favoritesImportPromise;

    favoritesImportPromise = (async () => {
      const favorites = getFavorites();
      const couplets = Object.values(favorites).filter(Boolean);
      if (couplets.length === 0) {
        localStorage.setItem(FAVORITES_SYNC_KEY, '1');
        return { imported: 0, skipped: 0, likes: [] };
      }

      try {
        const response = await fetch('/api/couplet-likes/import', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'same-origin',
          body: JSON.stringify({ couplets })
        });

        if (!response.ok) {
          throw new Error('favorites import failed');
        }

        localStorage.setItem(FAVORITES_SYNC_KEY, '1');
        return response.json();
      } catch (err) {
        console.error('favorites import failed', err);
        return null;
      } finally {
        favoritesImportPromise = null;
      }
    })();

    return favoritesImportPromise;
  }

  function showCoupletToast(message) {
    let toast = document.querySelector('.couplet-toast');
    if (!toast) {
      toast = document.createElement('div');
      toast.className = 'couplet-toast';
      document.body.appendChild(toast);
    }
    toast.textContent = message;
    toast.classList.add('couplet-toast--visible');
    clearTimeout(showCoupletToast._timer);
    showCoupletToast._timer = setTimeout(() => {
      toast.classList.remove('couplet-toast--visible');
    }, 2400);
  }

  function updateCoupletMenuLabels(root, { liked }) {
    root.classList.toggle('couplet-menu--liked', Boolean(liked));
    const favoriteBtn = root.querySelector('[data-action="favorite"]');
    if (favoriteBtn) {
      favoriteBtn.classList.toggle('is-liked', Boolean(liked));
      favoriteBtn.setAttribute('aria-pressed', liked ? 'true' : 'false');
    }
  }

  async function initCoupletMenus() {
    if (!POEM_DATA) return;

    const menus = document.querySelectorAll('[data-couplet-menu]');
    if (!menus.length) return;

    const poemData = POEM_DATA;
    const likedIndexes = new Set();

    if (usesServerFavorites()) {
      await importLocalFavoritesIfNeeded();
      try {
        const params = new URLSearchParams({
          poetId: poemData.poetId,
          bookId: poemData.bookId,
          sectionId: poemData.sectionId
        });
        const response = await fetch(`/api/couplet-likes?${params.toString()}`, {
          credentials: 'same-origin'
        });
        if (response.ok) {
          const data = await response.json();
          (data.likes || []).forEach(item => {
            if (typeof item.coupletIndex === 'number') {
              likedIndexes.add(item.coupletIndex);
            }
          });
        }
      } catch (err) {
        console.error('failed to load couplet likes', err);
      }
    }

    function setMenuOpen(root, open) {
      const trigger = root.querySelector('[data-couplet-menu-trigger]');
      const dropdown = root.querySelector('[data-couplet-menu-dropdown]');
      if (!trigger || !dropdown) return;
      root.classList.toggle('couplet-menu--open', open);
      dropdown.hidden = !open;
      trigger.setAttribute('aria-expanded', open ? 'true' : 'false');
    }

    function closeAllMenus(exceptRoot) {
      menus.forEach(root => {
        if (exceptRoot && root === exceptRoot) return;
        setMenuOpen(root, false);
      });
    }

    menus.forEach(root => {
      const trigger = root.querySelector('[data-couplet-menu-trigger]');
      const dropdown = root.querySelector('[data-couplet-menu-dropdown]');
      const coupletElement = root.closest('.couplet');
      if (!trigger || !dropdown || !coupletElement) return;

      const coupletId = trigger.dataset.coupletId;
      const verses = coupletElement.querySelectorAll('.verse');
      const coupletText = Array.from(verses).map(v => v.textContent.trim());
      const coupletIndex = parseInt(String(coupletId || '').split('-').pop(), 10);

      const coupletData = {
        poetId: poemData.poetId,
        poetName: poemData.poetName,
        bookId: poemData.bookId,
        bookTitle: poemData.bookTitle,
        sectionId: poemData.sectionId,
        sectionTitle: poemData.sectionTitle,
        coupletIndex,
        verses: coupletText
      };

      let liked = usesServerFavorites()
        ? likedIndexes.has(coupletIndex)
        : isFavorite(coupletId);

      const refreshLabels = () => {
        updateCoupletMenuLabels(root, { liked });
      };
      refreshLabels();

      trigger.addEventListener('click', event => {
        event.preventDefault();
        event.stopPropagation();
        trigger.blur();
        if (document.body.classList.contains('selecting-mode')) return;

        const willOpen = !root.classList.contains('couplet-menu--open');
        closeAllMenus();
        if (willOpen) {
          setMenuOpen(root, true);
          refreshLabels();
        }
      });

      const favoriteBtn = root.querySelector('[data-action="favorite"]');
      const shareBtn = root.querySelector('[data-action="share"]');

      if (favoriteBtn) {
        favoriteBtn.addEventListener('click', async event => {
          event.preventDefault();
          event.stopPropagation();
          favoriteBtn.blur();
          if (favoriteBtn.disabled) return;

          if (AUTH.isAuthenticated && !AUTH.hasUsername) {
            window.location.href = '/auth/username';
            return;
          }

          favoriteBtn.disabled = true;
          try {
            if (usesServerFavorites()) {
              liked = await apiToggleFavorite(coupletData, liked);
            } else {
              liked = toggleFavorite(coupletId, coupletData);
            }
            refreshLabels();

            favoriteBtn.classList.remove('is-pop', 'is-unpop');
            root.classList.remove('couplet-menu--like-pulse');
            void favoriteBtn.offsetWidth;
            favoriteBtn.classList.add(liked ? 'is-pop' : 'is-unpop');

            if (liked) {
              root.classList.add('couplet-menu--like-pulse');
              setTimeout(() => {
                closeAllMenus();
                root.classList.remove('couplet-menu--like-pulse');
                favoriteBtn.classList.remove('is-pop');
              }, 300);
            } else {
              closeAllMenus();
              favoriteBtn.classList.remove('is-unpop');
            }
          } catch (err) {
            console.error('toggle favorite error', err);
            closeAllMenus();
          } finally {
            favoriteBtn.disabled = false;
          }
        });
      }

      if (shareBtn) {
        shareBtn.addEventListener('click', event => {
          event.preventDefault();
          event.stopPropagation();
          shareBtn.blur();
          closeAllMenus();
          if (window.HaalComposer && typeof window.HaalComposer.open === 'function') {
            window.HaalComposer.open(coupletData, trigger);
          }
        });
      }
    });

    document.addEventListener('click', event => {
      if (event.target.closest('[data-couplet-menu]')) return;
      closeAllMenus();
    });
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape') closeAllMenus();
    });
  }

  async function removeFromTreasure(coupletData) {
    if (!coupletData) {
      throw new Error('این بیت کامل نیست.');
    }
    const coupletId = [
      coupletData.poetId,
      coupletData.bookId,
      coupletData.sectionId,
      coupletData.coupletIndex
    ].join('-');

    if (usesServerFavorites()) {
      let liked;
      try {
        liked = await apiToggleFavorite(coupletData, true);
      } catch (err) {
        if (err && err.message && /[\u0600-\u06FF]/.test(err.message)) throw err;
        throw new Error('حذف نشد. دوباره تلاش کنید.');
      }
      if (liked !== false) {
        throw new Error('حذف نشد. دوباره تلاش کنید.');
      }
    } else {
      removeFavorite(coupletId);
    }
    return true;
  }

  // Expose favorites API for inline scripts (favorites page)
  window.Favorites = {
    getFavorites,
    addFavorite,
    removeFavorite,
    toggleFavorite,
    isFavorite,
    importLocalFavoritesIfNeeded,
    usesServerFavorites,
    removeFromTreasure,
    setMindCouplet: setMindCoupletFromTreasure,
    showToast: showCoupletToast
  };

  // ----- Post drafts (localStorage) -----
  const DRAFT_KEY = 'heyrat_post_draft';

  function savePostDraft(draft) {
    try {
      localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
    } catch (err) {
      console.error('Failed to save draft', err);
    }
  }

  function loadPostDraft() {
    try {
      const stored = localStorage.getItem(DRAFT_KEY);
      if (!stored) return null;
      return JSON.parse(stored);
    } catch (err) {
      console.error('Failed to load draft', err);
      return null;
    }
  }

  function clearPostDraft() {
    try {
      localStorage.removeItem(DRAFT_KEY);
    } catch (err) {
      console.error('Failed to clear draft', err);
    }
  }

  async function publishDraft() {
    const draft = loadPostDraft();
    if (!draft) return false;

    if (!AUTH.isAuthenticated || !AUTH.hasDisplayName) {
      return false;
    }

    try {
      const response = await fetch('/api/posts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(draft)
      });

      if (response.status === 401) {
        return false;
      }

      if (response.status === 409) {
        return false;
      }

      if (!response.ok) {
        return false;
      }

      clearPostDraft();
      return true;
    } catch (err) {
      console.error('Failed to publish draft', err);
      return false;
    }
  }

  // ----- Poem share flow -----
  function toFaDigits(value) {
    return String(value).replace(/\d/g, digit => '۰۱۲۳۴۵۶۷۸۹'[digit]);
  }

  function isMobileShareTarget() {
    return window.matchMedia('(max-width: 768px)').matches;
  }

  async function copyToClipboard(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      return;
    }
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    document.execCommand('copy');
    area.remove();
  }

  async function shareOrCopyText(text) {
    if (isMobileShareTarget() && navigator.share) {
      try {
        await navigator.share({ text });
        return;
      } catch (err) {
        if (err && err.name === 'AbortError') return;
      }
    }
    await copyToClipboard(text);
    showToast({ message: 'کپی شد' });
  }

  async function shareOrCopyUrl(url, title) {
    if (isMobileShareTarget() && navigator.share) {
      try {
        await navigator.share({ url, title });
        return;
      } catch (err) {
        if (err && err.name === 'AbortError') return;
      }
    }
    await copyToClipboard(url);
    showToast({ message: 'لینک کپی شد' });
  }

  function formatCoupletText(coupletEl) {
    const verses = Array.from(coupletEl.querySelectorAll('.verse'))
      .map(verse => verse.textContent.trim())
      .filter(Boolean);
    return verses.join('\n');
  }

  function formatCoupletsShareText(coupletEls) {
    return coupletEls
      .map(formatCoupletText)
      .filter(Boolean)
      .join('\n\n');
  }

  function initPoemTitleToggle() {
    const root = document.querySelector('[data-poem-title]');
    const flow = root && root.querySelector('.poem-title__flow');
    const title = document.getElementById('poem-title-text');
    const toggle = root && root.querySelector('[data-poem-title-toggle]');
    const toggleLabel = toggle && toggle.querySelector('[data-poem-title-toggle-label]');
    if (!root || !flow || !title || !toggle || !toggleLabel) return;

    const fullTitle = title.textContent;
    let expanded = false;
    let measuring = false;

    function lineHeight() {
      return parseFloat(getComputedStyle(title).lineHeight) || 0;
    }

    function twoLineLimit() {
      return Math.ceil(lineHeight() * 2) + 1;
    }

    function titleFits() {
      return flow.scrollHeight <= twoLineLimit();
    }

    function placeToggle() {
      flow.appendChild(toggle);
    }

    function firstLineBreak(text) {
      title.textContent = text;
      const node = title.firstChild;
      if (!node || node.nodeType !== Node.TEXT_NODE || !text) return text.length;
      const range = document.createRange();
      range.setStart(node, 0);
      range.setEnd(node, 1);
      const firstRect = range.getClientRects()[0];
      if (!firstRect) return text.length;
      const startTop = firstRect.top;
      let low = 1;
      let high = text.length;
      let best = 1;
      while (low <= high) {
        const mid = (low + high) >> 1;
        range.setStart(node, 0);
        range.setEnd(node, mid);
        const rects = range.getClientRects();
        const last = rects[rects.length - 1];
        if (last && last.top <= startTop + 4) {
          best = mid;
          low = mid + 1;
        } else {
          high = mid - 1;
        }
      }
      return best;
    }

    function setClampedText(line1, line2) {
      title.replaceChildren(
        document.createTextNode(line1),
        document.createElement('br'),
        document.createTextNode(line2)
      );
    }

    function clippedRest(rest, count) {
      let slice = rest.slice(0, count).replace(/\s+$/u, '');
      if (count < rest.length) {
        const lastSpace = slice.lastIndexOf(' ');
        if (lastSpace > 0) slice = slice.slice(0, lastSpace);
      }
      return slice + '…';
    }

    function clampedLineFits() {
      const flowBox = flow.getBoundingClientRect();
      const toggleBox = toggle.getBoundingClientRect();
      const line = lineHeight();
      return titleFits() && toggleBox.top >= flowBox.top + line - 2 && toggleBox.bottom <= flowBox.bottom + 2;
    }

    function fitClampedTitle() {
      const breakAt = firstLineBreak(fullTitle);
      const line1 = fullTitle.slice(0, breakAt);
      const rest = fullTitle.slice(breakAt).replace(/^\s+/u, '');
      let low = 1;
      let high = Math.max(rest.length, 1);
      let best = clippedRest(rest, 1);
      while (low <= high) {
        const mid = (low + high) >> 1;
        const candidate = clippedRest(rest, mid);
        setClampedText(line1, candidate);
        if (clampedLineFits()) {
          best = candidate;
          low = mid + 1;
        } else {
          high = mid - 1;
        }
      }
      setClampedText(line1, best);
    }

    function titleOverflows() {
      toggle.hidden = true;
      placeToggle();
      title.textContent = fullTitle;
      root.classList.remove('poem-title--clamped', 'poem-title--expanded');
      return flow.scrollHeight > twoLineLimit();
    }

    function syncTitleToggle() {
      if (measuring) return;
      measuring = true;
      try {
        const overflows = titleOverflows();
        if (!overflows) {
          expanded = false;
          root.classList.remove('poem-title--clamped', 'poem-title--expanded');
          toggle.hidden = true;
          toggle.setAttribute('aria-expanded', 'false');
          toggle.setAttribute('aria-label', 'نمایش عنوان کامل');
          toggleLabel.textContent = 'بیشتر';
          title.textContent = fullTitle;
          placeToggle();
          return;
        }
        toggle.hidden = false;
        root.classList.toggle('poem-title--expanded', expanded);
        root.classList.toggle('poem-title--clamped', !expanded);
        toggle.setAttribute('aria-expanded', expanded ? 'true' : 'false');
        toggle.setAttribute('aria-label', expanded ? 'بستن عنوان' : 'نمایش عنوان کامل');
        toggleLabel.textContent = expanded ? 'کمتر' : 'بیشتر';
        placeToggle();
        if (expanded) title.textContent = fullTitle;
        else fitClampedTitle();
      } finally {
        measuring = false;
      }
    }

    toggle.addEventListener('click', () => {
      expanded = !expanded;
      syncTitleToggle();
    });

    syncTitleToggle();
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(syncTitleToggle).catch(() => {});
    }
    if (window.ResizeObserver) {
      const observer = new ResizeObserver(() => syncTitleToggle());
      observer.observe(root);
    } else {
      window.addEventListener('resize', syncTitleToggle);
    }
  }

  function initPoemShare() {
    const poemEl = document.querySelector('.poem');
    const bar = document.getElementById('share-selection-bar');
    const countEl = document.getElementById('share-selection-count');
    const imageHint = document.getElementById('share-image-hint');
    const fab = document.getElementById('poem-fab');
    const poemShareRoot = document.querySelector('[data-poem-share]');

    if (!poemEl || !bar) return;

    const poetName = poemEl.dataset.poetName?.trim() || '';
    const normalCouplets = Array.from(document.querySelectorAll('#normal-couplets .couplet'));
    const formatButtons = Array.from(bar.querySelectorAll('[data-share-format]'));
    const closeBarBtn = bar.querySelector('[data-share-bar-close]');

    let selecting = false;

    function getSelectableCouplets() {
      return Array.from(document.querySelectorAll('#normal-couplets .couplet'));
    }

    function getSelectedCouplets() {
      return getSelectableCouplets().filter(el => el.classList.contains('is-selected'));
    }

    function setCoupletSelected(couplet, selected) {
      couplet.classList.toggle('is-selected', selected);
      const check = couplet.querySelector('[data-couplet-check]');
      if (check) {
        check.setAttribute('aria-pressed', selected ? 'true' : 'false');
      }
    }

    function updateBar() {
      const count = getSelectedCouplets().length;
      if (countEl) {
        countEl.innerHTML = `اشتراک‌گذاری <strong>${toFaDigits(count)} بیت</strong> به صورت:`;
      }
      formatButtons.forEach(btn => {
        if (btn.dataset.shareFormat === 'image') {
          btn.disabled = count === 0 || count > 2;
          return;
        }
        btn.disabled = count === 0;
      });
      if (imageHint) imageHint.hidden = count <= 2;
    }

    function enterSelection(preselectCouplet) {
      if (document.body.classList.contains('focus-mode-active') && window.exitFocusMode) {
        window.exitFocusMode();
      }

      let target = preselectCouplet;
      if (target && !target.closest('#normal-couplets')) {
        const index = target.dataset.coupletIndex;
        target = document.querySelector(`#normal-couplets [data-couplet-index="${index}"]`) || null;
      }

      selecting = true;
      document.body.classList.add('selecting-mode');
      bar.classList.add('share-bar--open');
      bar.setAttribute('aria-hidden', 'false');

      if (fab) fab.style.display = 'none';

      getSelectableCouplets().forEach(couplet => {
        if (!target || couplet !== target) {
          setCoupletSelected(couplet, false);
        }
      });

      if (target) {
        setCoupletSelected(target, true);
        target.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }

      updateBar();
    }

    function exitSelection() {
      selecting = false;
      document.body.classList.remove('selecting-mode');
      bar.classList.remove('share-bar--open');
      bar.setAttribute('aria-hidden', 'true');
      getSelectableCouplets().forEach(couplet => {
        setCoupletSelected(couplet, false);
      });

      if (fab && window.innerWidth <= 680) {
        fab.style.display = 'flex';
      }
    }

    async function handleTextShare() {
      const selected = getSelectedCouplets();
      if (!selected.length) return;
      const text = formatCoupletsShareText(selected);
      await shareOrCopyText(text);
      exitSelection();
    }

    function handleImageShare(trigger) {
      const selected = getSelectedCouplets();
      if (!selected.length || selected.length > 2) return;
      if (!window.HaalComposer || typeof window.HaalComposer.open !== 'function') return;
      const verses = selected.flatMap(couplet =>
        Array.from(couplet.querySelectorAll('.verse'))
          .map(verse => verse.textContent.trim())
          .filter(Boolean)
      );
      window.HaalComposer.open({
        poetName,
        verses
      }, trigger);
    }

    getSelectableCouplets().forEach(couplet => {
      function toggleCoupletSelection(event) {
        if (!selecting) return;
        if (event.target.closest('[data-couplet-menu]')) return;
        event.preventDefault();
        setCoupletSelected(couplet, !couplet.classList.contains('is-selected'));
        updateBar();
      }

      couplet.addEventListener('click', toggleCoupletSelection);
    });

    formatButtons.forEach(btn => {
      btn.addEventListener('click', async () => {
        if (btn.disabled) return;
        const format = btn.dataset.shareFormat;
        if (format === 'text') {
          await handleTextShare();
        } else if (format === 'image') {
          handleImageShare(btn);
        }
      });
    });

    if (closeBarBtn) {
      closeBarBtn.addEventListener('click', exitSelection);
    }

    document.addEventListener('keydown', event => {
      if (event.key !== 'Escape') return;
      if (document.body.classList.contains('haal-composer-open')) return;
      if (selecting) exitSelection();
    });

    if (poemShareRoot) {
      const trigger = poemShareRoot.querySelector('[data-poem-share-trigger]');
      const menu = poemShareRoot.querySelector('[data-poem-share-menu]');

      function closePoemMenu() {
        if (!menu || !trigger) return;
        menu.hidden = true;
        trigger.setAttribute('aria-expanded', 'false');
        poemShareRoot.classList.remove('poem-share--open');
      }

      function setPoemShareStep(step) {
        if (!menu) return;
        menu.querySelectorAll('[data-poem-share-step]').forEach(panel => {
          panel.hidden = panel.dataset.poemShareStep !== step;
        });
      }

      function openPoemMenu() {
        if (!menu || !trigger) return;
        setPoemShareStep('choice');
        menu.hidden = false;
        trigger.setAttribute('aria-expanded', 'true');
        poemShareRoot.classList.add('poem-share--open');
      }

      if (trigger && menu) {
        trigger.addEventListener('click', event => {
          event.stopPropagation();
          if (menu.hidden) openPoemMenu();
          else closePoemMenu();
        });

        menu.addEventListener('click', event => event.stopPropagation());

        menu.querySelectorAll('[data-action]').forEach(btn => {
          btn.addEventListener('click', async () => {
            const action = btn.dataset.action;
            if (action === 'poem-whole') {
              setPoemShareStep('whole');
              return;
            }
            closePoemMenu();
            if (action === 'poem-text') {
              const text = formatCoupletsShareText(normalCouplets);
              await shareOrCopyText(text);
            } else if (action === 'poem-select') {
              enterSelection(null);
            } else if (action === 'poem-link') {
              await shareOrCopyUrl(window.location.href.split('?')[0], document.title);
            }
          });
        });

        document.addEventListener('click', closePoemMenu);
        document.addEventListener('keydown', event => {
          if (event.key === 'Escape') closePoemMenu();
        });
      }
    }

    window.PoemShare = {
      enter: enterSelection,
      exit: exitSelection
    };
  }

  function initFeedInteractions() {
    const feed = document.getElementById('feed');
    if (!feed) return;

    feed.addEventListener('click', async (event) => {
      const likeButton = event.target.closest('[data-like-button]');
      if (!likeButton) return;

      event.preventDefault();

      if (!AUTH.isAuthenticated) {
        window.location.href = '/auth/login';
        return;
      }

      if (!AUTH.hasDisplayName) {
        window.location.href = '/profile/display-name';
        return;
      }

      if (likeButton.disabled) return;

      const postId = likeButton.dataset.postId;
      if (!postId) return;

      const isActive = likeButton.getAttribute('aria-pressed') === 'true';
      likeButton.disabled = true;

      try {
        const response = await fetch(`/api/posts/${postId}/likes`, {
          method: isActive ? 'DELETE' : 'POST'
        });

        if (response.status === 401) {
          window.location.href = '/auth/login';
          return;
        }

        if (response.status === 409) {
          const data = await response.json().catch(() => ({}));
          window.location.href = data.redirect || '/profile/display-name';
          return;
        }

        if (!response.ok) {
          throw new Error('toggle like failed');
        }

        const data = await response.json().catch(() => ({}));
        const likeCount = typeof data.likeCount === 'number' ? data.likeCount : null;
        const liked = typeof data.liked === 'boolean' ? data.liked : !isActive;

        likeButton.setAttribute('aria-pressed', liked ? 'true' : 'false');
        likeButton.setAttribute('aria-label', liked ? 'لغو پسند' : 'پسند');
        likeButton.classList.toggle('feed-post__like-button--active', liked);

        const iconEl = likeButton.querySelector('.feed-post__like-icon');
        if (iconEl) {
          iconEl.setAttribute('fill', liked ? 'currentColor' : 'none');
        }

        const countEl = likeButton.querySelector('[data-like-count]');
        if (countEl && likeCount !== null) {
          countEl.textContent = likeCount.toLocaleString('fa-IR');
        }
      } catch (err) {
        console.error('toggle like error', err);
        showToast({ message: 'ثبت پسند با خطا مواجه شد.' });
      } finally {
        likeButton.disabled = false;
      }
    });
  }

  // Expose publishDraft for use in other pages
  window.publishDraft = publishDraft;

  // ----- Focus Mode (Mobile) -----
  function initFocusMode() {
    const focusMode = document.getElementById('focus-mode');
    const normalCouplets = document.getElementById('normal-couplets');
    const focusCouplets = focusMode?.querySelector('.focus-mode__couplets');
    const prevBtn = document.getElementById('focus-mode-prev');
    const nextBtn = document.getElementById('focus-mode-next');
    const exitBtn = document.getElementById('focus-mode-exit');
    
    if (!focusMode || !focusCouplets || !prevBtn || !nextBtn || !exitBtn) return;

    let activeIndex = 0;
    let allCouplets = Array.from(focusCouplets.querySelectorAll('.couplet'));
    const totalCouplets = allCouplets.length;

    if (totalCouplets === 0) return;

    function getVisibleIndices() {
      // Show: [activeIndex - 1, activeIndex, activeIndex + 1, activeIndex + 2]
      const indices = [];
      const start = Math.max(0, activeIndex - 1);
      const end = Math.min(totalCouplets - 1, activeIndex + 2);
      
      for (let i = start; i <= end; i++) {
        indices.push(i);
      }
      return indices;
    }

    function updateCoupletVisibility() {
      const visibleIndices = getVisibleIndices();
      
      allCouplets.forEach((couplet, index) => {
        const isVisible = visibleIndices.includes(index);
        const isActive = index === activeIndex;
        
        if (isVisible) {
          couplet.style.display = '';
          couplet.classList.toggle('couplet--active', isActive);
          couplet.classList.toggle('couplet--inactive', !isActive);
          
          // Add animation class
          couplet.classList.add('couplet--transitioning');
          setTimeout(() => {
            couplet.classList.remove('couplet--transitioning');
          }, 500);
        } else {
          couplet.style.display = 'none';
          couplet.classList.remove('couplet--active', 'couplet--inactive');
        }
      });
    }

    function updateNavigationButtons() {
      prevBtn.disabled = activeIndex === 0;
      nextBtn.disabled = activeIndex === totalCouplets - 1;
    }

    function goToNextCouplet() {
      if (activeIndex < totalCouplets - 1) {
        activeIndex++;
        updateCoupletVisibility();
        updateNavigationButtons();
      }
    }

    function goToPreviousCouplet() {
      if (activeIndex > 0) {
        activeIndex--;
        updateCoupletVisibility();
        updateNavigationButtons();
      }
    }

    function enterFocusMode() {
      if (window.PoemShare && typeof window.PoemShare.exit === 'function') {
        window.PoemShare.exit();
      }

      // Hide normal view elements
      if (normalCouplets) normalCouplets.style.display = 'none';
      const header = document.querySelector('header');
      const breadcrumb = document.querySelector('.breadcrumb');
      const poemTitleRow = document.querySelector('.poem-title-row');
      const poemNav = document.querySelector('.poem-nav');
      const bottomNav = document.querySelector('.bottom-nav');
      const fab = document.getElementById('poem-fab');
      
      if (header) header.style.display = 'none';
      if (breadcrumb) breadcrumb.style.display = 'none';
      if (poemTitleRow) poemTitleRow.style.display = 'none';
      if (poemNav) poemNav.style.display = 'none';
      if (bottomNav) bottomNav.style.display = 'none';
      if (fab) fab.style.display = 'none';
      
      // Show focus mode
      focusMode.style.display = 'block';
      document.body.classList.add('focus-mode-active');
      
      // Initialize state
      activeIndex = 0;
      updateCoupletVisibility();
      updateNavigationButtons();
      
      // Scroll to top
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    function exitFocusMode() {
      // Show normal view elements
      if (normalCouplets) normalCouplets.style.display = '';
      const header = document.querySelector('header');
      const breadcrumb = document.querySelector('.breadcrumb');
      const poemTitleRow = document.querySelector('.poem-title-row');
      const poemNav = document.querySelector('.poem-nav');
      const bottomNav = document.querySelector('.bottom-nav');
      const fab = document.getElementById('poem-fab');
      
      if (header) header.style.display = '';
      if (breadcrumb) breadcrumb.style.display = '';
      if (poemTitleRow) poemTitleRow.style.display = '';
      if (poemNav) poemNav.style.display = '';
      if (bottomNav) bottomNav.style.display = '';
      if (fab) fab.style.display = '';
      
      // Hide focus mode
      focusMode.style.display = 'none';
      document.body.classList.remove('focus-mode-active');
      
      // Scroll to active couplet in normal view
      const activeCouplet = normalCouplets?.querySelector(`[data-couplet-index="${activeIndex}"]`);
      if (activeCouplet) {
        activeCouplet.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }

    // Event listeners
    prevBtn.addEventListener('click', goToPreviousCouplet);
    nextBtn.addEventListener('click', goToNextCouplet);
    exitBtn.addEventListener('click', exitFocusMode);

    // Keyboard navigation
    document.addEventListener('keydown', (e) => {
      if (!document.body.classList.contains('focus-mode-active')) return;
      
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
        e.preventDefault();
        goToNextCouplet();
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
        e.preventDefault();
        goToPreviousCouplet();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        exitFocusMode();
      }
    });

    // Touch/Swipe navigation
    let touchStartY = 0;
    let touchEndY = 0;
    const minSwipeDistance = 50; // Minimum distance for a swipe

    focusMode.addEventListener('touchstart', (e) => {
      touchStartY = e.changedTouches[0].screenY;
    }, { passive: true });

    focusMode.addEventListener('touchend', (e) => {
      if (!document.body.classList.contains('focus-mode-active')) return;
      
      touchEndY = e.changedTouches[0].screenY;
      const swipeDistance = touchEndY - touchStartY;
      
      // Check if swipe distance is significant enough
      if (Math.abs(swipeDistance) >= minSwipeDistance) {
        if (swipeDistance < 0) {
          // Swipe up (negative distance) = next couplet
          goToNextCouplet();
        } else {
          // Swipe down (positive distance) = previous couplet
          goToPreviousCouplet();
        }
      }
    }, { passive: true });

    // Expose focus mode helpers for FAB / share
    window.enterFocusMode = enterFocusMode;
    window.exitFocusMode = exitFocusMode;
  }

  // ----- Poem FAB Menu (Mobile) -----
  function initPoemFabMenu() {
    const fab = document.getElementById('poem-fab');
    const menu = document.getElementById('poem-fab-menu');
    if (!fab || !menu) return;

    const backdrop = menu.querySelector('.poem-fab-menu__backdrop');
    const menuItems = menu.querySelectorAll('.poem-fab-menu__item');
    let isOpen = false;

    function openMenu() {
      isOpen = true;
      fab.style.opacity = '0';
      setTimeout(() => {
        if (isOpen) {
          fab.style.display = 'none';
        }
      }, 100);
      menu.classList.add('poem-fab-menu--open');
      fab.setAttribute('aria-expanded', 'true');
      menu.setAttribute('aria-hidden', 'false');
    }

    function showFab() {
      if (isOpen) return;
      if (document.querySelector('.color-picker.color-picker--open')) return;
      fab.style.display = 'flex';
      requestAnimationFrame(() => {
        fab.style.opacity = '0.6';
      });
    }

    function hideFab() {
      fab.style.opacity = '0';
      fab.style.display = 'none';
    }

    function closeMenu(options = {}) {
      const restoreFab = options.restoreFab !== false;
      isOpen = false;
      menu.classList.remove('poem-fab-menu--open');
      fab.setAttribute('aria-expanded', 'false');
      menu.setAttribute('aria-hidden', 'true');
      if (restoreFab) {
        setTimeout(() => {
          if (!isOpen) showFab();
        }, 120);
      }
    }

    function toggleMenu() {
      if (isOpen) {
        closeMenu();
      } else {
        openMenu();
      }
    }

    window.PoemFab = {
      show: showFab,
      hide: hideFab
    };

    // FAB click toggles menu
    fab.addEventListener('click', (e) => {
      e.stopPropagation();
      fab.blur();
      toggleMenu();
    });

    // Backdrop click closes menu
    if (backdrop) {
      backdrop.addEventListener('click', closeMenu);
    }

    // Menu item clicks
    menuItems.forEach(item => {
      item.addEventListener('click', (e) => {
        e.stopPropagation();
        const action = item.dataset.action;

        if (action === 'font-decrease' || action === 'font-increase') {
          // Font controls should not close the menu
          if (action === 'font-decrease') {
            adjustFontSize(-0.15);
          } else if (action === 'font-increase') {
            adjustFontSize(0.15);
          }
          return;
        }

        if (action === 'theme') {
          // Replace FAB menu with color picker; keep FAB hidden.
          closeMenu({ restoreFab: false });
          hideFab();
          setTimeout(() => {
            if (window.ColorPicker) {
              window.ColorPicker.open();
            }
          }, 100);
          return;
        }

        // Close menu for other actions
        closeMenu();

        if (action === 'focus') {
          if (window.enterFocusMode) {
            window.enterFocusMode();
          }
        }
      });
    });

    // Close menu on Escape key
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && isOpen) {
        closeMenu();
      }
    });

    // Close menu when clicking outside
    document.addEventListener('click', (e) => {
      if (isOpen && !menu.contains(e.target) && !fab.contains(e.target)) {
        closeMenu();
      }
    });
  }

  // ----- Font Size Controls -----
  const FONT_SIZE_KEY = 'heyraan-font-size';
  const FONT_SIZE_MIN = 0.7;
  const FONT_SIZE_MAX = 2;
  const FONT_SIZE_STEP = 0.15;

  function getVerseElements() {
    return document.querySelectorAll('.verse, .focus-mode .verse');
  }

  function applyFontSize(size) {
    const verses = getVerseElements();
    verses.forEach(verse => {
      verse.style.fontSize = size + 'em';
    });
  }

  function adjustFontSize(delta) {
    const currentSize = parseFloat(localStorage.getItem(FONT_SIZE_KEY)) || 1;
    let newSize = currentSize + delta;
    newSize = Math.max(FONT_SIZE_MIN, Math.min(FONT_SIZE_MAX, newSize));
    localStorage.setItem(FONT_SIZE_KEY, newSize);
    applyFontSize(newSize);
  }

  function initFontSize() {
    const savedSize = localStorage.getItem(FONT_SIZE_KEY);
    if (savedSize) {
      applyFontSize(parseFloat(savedSize));
    }
  }

  // ----- Section List Pagination (API-based Lazy Loading) -----
  function initSectionPagination() {
    const sectionList = document.getElementById('section-list');
    const loader = document.getElementById('section-loader');
    const bookSection = document.querySelector('.book[data-poet-id][data-book-id]');
    
    if (!sectionList || !loader || !bookSection) return;
    
    const poetId = bookSection.dataset.poetId;
    const bookId = bookSection.dataset.bookId;
    const totalSections = parseInt(sectionList.dataset.totalSections, 10);
    let currentPage = parseInt(sectionList.dataset.currentPage, 10);
    let isLoading = false;
    const loadedCountEl = document.getElementById('loaded-count');
    
    async function loadMoreSections() {
      if (isLoading) return;
      
      isLoading = true;
      loader.classList.add('section-loader--loading');
      
      const nextPage = currentPage + 1;
      
      try {
        const response = await fetch(`/api/books/${poetId}/${bookId}/sections?page=${nextPage}`);
        
        if (!response.ok) {
          throw new Error('Failed to load sections');
        }
        
        const data = await response.json();
        
        if (data.sections && data.sections.length > 0) {
          // Add new sections to the list
          data.sections.forEach((section, index) => {
            const li = document.createElement('li');
            li.className = 'section-item section-item--revealing';
            li.innerHTML = `
              <a href="/${poetId}/${bookId}/${section.id}">
                <span>${section.title}</span>
              </a>
            `;
            sectionList.appendChild(li);
            
            // Remove animation class after it completes
            setTimeout(() => {
              li.classList.remove('section-item--revealing');
            }, 400 + (index * 30)); // Staggered animation
          });
          
          currentPage = data.page;
          sectionList.dataset.currentPage = currentPage;
          
          // Update progress counter
          const currentCount = sectionList.querySelectorAll('.section-item').length;
          if (loadedCountEl) {
            loadedCountEl.textContent = currentCount.toLocaleString('fa-IR');
          }
          
          // Hide loader if no more sections
          if (!data.hasMore) {
            loader.style.display = 'none';
          }
        }
      } catch (error) {
        console.error('Error loading sections:', error);
        loader.querySelector('.section-loader__text').textContent = 'خطا در بارگذاری. دوباره تلاش کنید.';
      } finally {
        loader.classList.remove('section-loader--loading');
        isLoading = false;
      }
    }
    
    // Scroll-based detection
    function handleScroll() {
      if (isLoading || loader.style.display === 'none') return;
      
      const scrollPosition = window.innerHeight + window.scrollY;
      const loaderPosition = loader.offsetTop;
      
      // Trigger when user is within 300px of the loader
      if (scrollPosition >= loaderPosition - 300) {
        loadMoreSections();
      }
    }
    
    // Throttle scroll events for performance
    let scrollTimeout;
    window.addEventListener('scroll', () => {
      if (scrollTimeout) return;
      scrollTimeout = setTimeout(() => {
        handleScroll();
        scrollTimeout = null;
      }, 150);
    }, { passive: true });
    
    // Also trigger on initial load if page is short
    handleScroll();
  }

  // ----- Random Section Button -----
  function initRandomSectionButton() {
    const btn = document.getElementById('random-section-btn');
    if (!btn) return;

    const sectionIds = JSON.parse(btn.dataset.sectionIds);
    const poetId = btn.dataset.poetId;
    const bookId = btn.dataset.bookId;
    const textSpan = btn.querySelector('.random-section-btn__text');
    const originalText = 'فال شما';
    const loadingText = 'در حال گرفتن فال شما...';

    function resetButtonState() {
      btn.classList.remove('random-section-btn--loading');
      btn.disabled = false;
      textSpan.textContent = originalText;
    }

    // Reset on initial load
    resetButtonState();

    // Handle back-forward cache restore (Chrome/Safari)
    window.addEventListener('pageshow', (event) => {
      if (event.persisted) {
        // Page was restored from bfcache
        resetButtonState();
      }
    });

    btn.addEventListener('click', () => {
      // Add loading state
      btn.classList.add('random-section-btn--loading');
      btn.disabled = true;
      textSpan.textContent = loadingText;

      // Generate random index
      const randomIndex = Math.floor(Math.random() * sectionIds.length);
      const randomSectionId = sectionIds[randomIndex];

      // Navigate after 1 second (allowing animation to complete)
      setTimeout(() => {
        window.location.href = `/${poetId}/${bookId}/${randomSectionId}`;
      }, 1000);
    });
  }

  // ----- Highlight Search Result -----
  function initHighlightedCouplet() {
    // Disabled for now - scroll and highlight not working
  }

  function onReady(fn) {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', fn);
    } else {
      fn();
    }
  }

  function initAuthLoginForm() {
    const form = document.getElementById('authLoginForm');
    if (!form) return;

    const identifierInput = document.getElementById('loginIdentifierInput');
    const identifierError = document.getElementById('loginIdentifierError');
    const modeInput = document.getElementById('authModeInput');
    const submitBtn = document.getElementById('authSubmitBtn');
    const submitLabel = document.getElementById('authSubmitLabel');
    const loginPanel = document.getElementById('authLoginPasswordPanel');
    const setPanel = document.getElementById('authSetPasswordPanel');
    const setConfirmPanel = document.getElementById('authSetPasswordConfirmPanel');
    const loginPasswordInput = document.getElementById('loginPasswordInput');
    const setPasswordInput = document.getElementById('setPasswordInput');
    const setPasswordConfirmInput = document.getElementById('setPasswordConfirmInput');
    const loginPasswordError = document.getElementById('loginPasswordError');
    const setPasswordError = document.getElementById('setPasswordError');
    const setPasswordConfirmError = document.getElementById('setPasswordConfirmError');

    if (
      !identifierInput ||
      !modeInput ||
      !submitBtn ||
      !submitLabel ||
      !loginPanel ||
      !setPanel ||
      !setConfirmPanel ||
      !loginPasswordInput ||
      !setPasswordInput ||
      !setPasswordConfirmInput
    ) {
      return;
    }

    let step = form.dataset.step || '';
    let lockedIdentifier = step ? identifierInput.value.trim() : '';
    let lookupInFlight = false;

    function setLoading(isLoading) {
      submitBtn.classList.toggle('is-loading', isLoading);
      submitBtn.disabled = isLoading;
      submitBtn.setAttribute('aria-busy', isLoading ? 'true' : 'false');
    }

    function setFieldError(el, message) {
      if (!el) return;
      el.textContent = message || '';
    }

    function clearStepErrors() {
      setFieldError(identifierError, '');
      setFieldError(loginPasswordError, '');
      setFieldError(setPasswordError, '');
      setFieldError(setPasswordConfirmError, '');
      identifierInput.classList.remove('invalid');
      loginPasswordInput.classList.remove('invalid');
      setPasswordInput.classList.remove('invalid');
      setPasswordConfirmInput.classList.remove('invalid');
    }

    function clearEnterAnimation(panel) {
      panel.classList.remove('auth-step-panel--enter', 'auth-step-panel--enter-delayed');
    }

    function revealPanel(panel, { animate = true, delay = false } = {}) {
      const wasHidden = panel.hidden;
      clearEnterAnimation(panel);
      panel.hidden = false;
      if (!animate || !wasHidden) return;
      // Restart CSS enter animation when a step panel appears.
      void panel.offsetWidth;
      panel.classList.add('auth-step-panel--enter');
      if (delay) panel.classList.add('auth-step-panel--enter-delayed');
    }

    function hidePanel(panel) {
      clearEnterAnimation(panel);
      panel.hidden = true;
    }

    function applyStep(nextStep, { animate = true } = {}) {
      step = nextStep || '';
      form.dataset.step = step;
      modeInput.value = step;

      const isLogin = step === 'login';
      const isSet = step === 'set_password' || step === 'signup';

      if (isLogin) {
        revealPanel(loginPanel, { animate });
      } else {
        hidePanel(loginPanel);
      }

      if (isSet) {
        revealPanel(setPanel, { animate });
        revealPanel(setConfirmPanel, { animate, delay: true });
      } else {
        hidePanel(setPanel);
        hidePanel(setConfirmPanel);
      }

      loginPasswordInput.disabled = !isLogin;
      setPasswordInput.disabled = !isSet;
      setPasswordConfirmInput.disabled = !isSet;

      loginPasswordInput.name = isLogin ? 'password' : 'password_login';
      setPasswordInput.name = isSet ? 'password' : 'password_new';
      setPasswordConfirmInput.name = isSet ? 'passwordConfirm' : 'passwordConfirm_unused';

      submitLabel.textContent = isLogin ? 'ورود' : 'ادامه';

      if (isLogin) {
        loginPasswordInput.focus();
      } else if (isSet) {
        setPasswordInput.focus();
      }
    }

    function resetToIdentifierStep() {
      lockedIdentifier = '';
      applyStep('', { animate: false });
      loginPasswordInput.value = '';
      setPasswordInput.value = '';
      setPasswordConfirmInput.value = '';
      clearStepErrors();
    }

    // Initial paint: show any server-rendered step without entrance motion.
    applyStep(step, { animate: false });

    identifierInput.addEventListener('input', () => {
      if (!step) return;
      if (identifierInput.value.trim() === lockedIdentifier) return;
      resetToIdentifierStep();
    });

    form.addEventListener('submit', async event => {
      if (step) {
        if (submitBtn.classList.contains('is-loading')) {
          event.preventDefault();
          return;
        }
        setLoading(true);
        return;
      }

      event.preventDefault();
      if (lookupInFlight) return;

      const identifier = identifierInput.value.trim();
      clearStepErrors();

      if (!identifier) {
        identifierInput.classList.add('invalid');
        setFieldError(identifierError, 'ایمیل یا نام کاربری را وارد کنید.');
        return;
      }

      lookupInFlight = true;
      setLoading(true);

      try {
        const nextInput = form.querySelector('input[name="next"]');
        const payload = { identifier };
        if (nextInput && nextInput.value) {
          payload.next = nextInput.value;
        }

        const response = await fetch('/auth/login/lookup', {
          method: 'POST',
          headers: {
            Accept: 'application/json',
            'Content-Type': 'application/json'
          },
          body: JSON.stringify(payload),
          credentials: 'same-origin'
        });

        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
          identifierInput.classList.add('invalid');
          setFieldError(
            identifierError,
            data.error || 'درخواست ناموفق بود. دوباره امتحان کنید.'
          );
          return;
        }

        lockedIdentifier = data.identifier || identifier;
        identifierInput.value = lockedIdentifier;
        applyStep(data.mode);
      } catch (err) {
        identifierInput.classList.add('invalid');
        setFieldError(identifierError, 'ارتباط برقرار نشد. دوباره امتحان کنید.');
      } finally {
        lookupInFlight = false;
        setLoading(false);
      }
    });
  }

  onReady(async () => {
    initTheme();
    initColorPicker();
    initHeaderSettingsMenu();
    initAuthLoginForm();
    await importLocalFavoritesIfNeeded();
    await initCoupletMenus();
    initPoemTitleToggle();
    initPoemShare();
    initFeedInteractions();
    initPoemFabMenu();
    initFontSize();
    initFocusMode();
    initSectionPagination();
    initRandomSectionButton();
    initHighlightedCouplet();

    // Check for draft and auto-publish if user is authenticated and has display name
    // Also check URL params for draft flag (after login/display-name)
    const urlParams = new URLSearchParams(window.location.search);
    const hasDraftParam = urlParams.has('draft');

    if (AUTH.isAuthenticated && AUTH.hasDisplayName) {
      const published = await publishDraft();
      if (published) {
        // Redirect to feed page after publishing draft
        window.location.href = '/feed';
        return;
      }
    }
  });
})();
