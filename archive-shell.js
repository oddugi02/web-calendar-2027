function createArchiveShell({ monthName }) {
  const byId = id => document.getElementById(id);
  const root = byId('archiveLayer');
  const desk = byId('aeroWindows');
  const dialog = byId('aeroRecord');
  const form = byId('aeroForm');
  const notice = byId('aeroNotice');
  const palette = { Music: '#a8cbff', Image: '#bce7b1', Book: '#f5dda9', Movie: '#9fb4d6', Memo: '#fff2a8' };
  const windows = new Map();
  const storageKey = 'web-calendar-2027.archive-shell-records';
  let saved = [];
  try {
    const value = JSON.parse(localStorage.getItem(storageKey) || '[]');
    if (Array.isArray(value)) saved = value;
  } catch {}
  const legacyKey = 'web-calendar-2027.archive';
  try {
    const legacy = JSON.parse(localStorage.getItem(legacyKey) || '{}');
    for (const [key, records] of Object.entries(legacy)) {
      const match = /^(\d+)-(Music|Image|Book|Movie|Memo)$/.exec(key);
      if (!match || !Array.isArray(records)) continue;
      records.forEach((record, index) => {
        const id = 'legacy-' + key + '-' + index;
        if (saved.some(item => item.id === id)) return;
        saved.push({ ...record, id, type: match[2], monthKey: '2027-' + match[1].padStart(2, '0'),
          coverUrl: record.image || null });
      });
    }
  } catch {}
  const fieldsByType = {
    Music: [['creator', 'Artist'], ['link', 'Track link', 'url'], ['youtubeLink', 'Official YouTube or YouTube Music link', 'url'], ['image', 'Album cover', 'file'], ['duration', 'Length in seconds', 'number'], ['year', 'Release year', 'number'], ['genre', 'Genre']],
    Image: [['image', 'Photo', 'file']],
    Book: [['creator', 'Author'], ['status', 'Reading status', 'select'], ['image', 'Book cover', 'file'], ['link', 'Book link', 'url']],
    Movie: [['creator', 'Director'], ['rating', 'Rating (1–5)', 'number'], ['image', 'Poster', 'file'], ['link', 'Trailer link', 'url']],
    Memo: []
  };
  const bookStatuses = ['Reading', 'Finished', 'Wishlist'];
  const musicRankKey = 'web-calendar-2027.music-ranks';
  const musicRecords = () => saved.filter(item => item.type === 'Music' && item.monthKey === monthKey() && !item.deleted);
  const normalizeTrack = value => (value || '').normalize('NFKC').trim().toLowerCase();
  function sameTrack(a, b) {
    if (a.id === b.id) return true;
    if (a.spotifyId && b.spotifyId) return a.spotifyId === b.spotifyId;
    const artist = normalizeTrack(a.creator);
    if (!artist || artist !== normalizeTrack(b.creator)) return false;
    const title = track => {
      const name = normalizeTrack(track.title);
      return artist === 'kana-boon' && name === 'silhouette' ? 'シルエット' : name;
    };
    return title(a) === title(b);
  }
  let editor, month, active, z = 0;
  let sound = true, context;

  function button(label, action, accessibleName = label) {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'aero-gel';
    el.textContent = label;
    el.setAttribute('aria-label', accessibleName);
    el.onclick = action;
    return el;
  }

  const monthKey = () => '2027-' + String(month).padStart(2, '0');
  const daysInMonth = () => new Date(Date.UTC(2027, month, 0)).getUTCDate();

  function activate(category, focus = false) {
    const target = windows.get(category);
    if (!target) return;
    active = category;
    target.panel.hidden = false;
    target.panel.style.zIndex = ++z;
    for (const [name, item] of windows) item.panel.toggleAttribute('data-active', name === active);
    if (focus) { if (target.music) target.music.focus(); else target.header.focus(); }
  }

  function selectTop(fallback) {
    const top = [...windows.entries()]
      .sort((a, b) => Number(b[1].panel.style.zIndex) - Number(a[1].panel.style.zIndex))[0];
    active = null;
    if (top) activate(top[0], true);
    else {
      root.hidden = true;
      fallback?.focus();
    }
  }

  function placeWindow(panel, left, top) {
    panel.style.left = Math.max(0, Math.min(root.clientWidth - panel.offsetWidth, left)) + 'px';
    panel.style.top = Math.max(0, Math.min(root.clientHeight - panel.offsetHeight, top)) + 'px';
  }

  function windowGeometry(panel, header, grip, category) {
    let drag;
    function capture(event, handle, resizing) {
      if (event.button !== 0 || panel.hasAttribute('data-maximized') ||
          (!resizing && event.target.closest('button'))) return;
      const { offsetLeft:left, offsetTop:top, offsetWidth:width, offsetHeight:height } = panel;
      drag = { id:event.pointerId, x:event.clientX, y:event.clientY, left, top, width, height };
      panel.setAttribute('data-positioned', '');
      if (!panel.hasAttribute('data-minimized')) {
        panel.style.width = width + 'px';
        if (category !== 'Music') panel.style.height = height + 'px';
      }
      placeWindow(panel, left, top);
      handle.setPointerCapture(event.pointerId);
      event.preventDefault();
    }

    function resize(width, height, desiredWidth) {
      if (!width || !height) return;
      const ratio = category === 'Music' ? 591.11 / 552.05 : width / height;
      const room = Math.min(root.clientWidth - panel.offsetLeft,
        (root.clientHeight - panel.offsetTop) * ratio);
      if (room <= 0) return;
      const next = Math.min(room, Math.max(Math.min(200, room), desiredWidth));
      panel.setAttribute('data-positioned', '');
      panel.style.width = next + 'px';
      if (category !== 'Music') panel.style.height = next / ratio + 'px';
    }

    header.onpointerdown = event => capture(event, header, false);
    grip.onpointerdown = event => capture(event, grip, true);
    header.onpointermove = event => {
      if (drag?.id !== event.pointerId) return;
      placeWindow(panel, drag.left + event.clientX - drag.x, drag.top + event.clientY - drag.y);
    };
    grip.onpointermove = event => {
      if (drag?.id !== event.pointerId) return;
      const dx = event.clientX - drag.x, dy = event.clientY - drag.y;
      const ratio = drag.width / drag.height;
      resize(drag.width, drag.height, drag.width + (dx + dy / ratio) / (1 + 1 / (ratio * ratio)));
    };
    for (const handle of [header, grip]) handle.onlostpointercapture = () => { drag = null; };
    grip.onkeydown = event => {
      const direction = { ArrowRight:1, ArrowDown:1, ArrowLeft:-1, ArrowUp:-1 }[event.key];
      if (!direction) return;
      event.preventDefault();
      const {offsetLeft, offsetTop, offsetWidth, offsetHeight} = panel;
      panel.setAttribute('data-positioned', '');
      placeWindow(panel, offsetLeft, offsetTop);
      resize(offsetWidth, offsetHeight, offsetWidth + direction * 24);
    };
  }

  function launch(category, opener) {
    if (windows.has(category)) {
      const existing = windows.get(category);
      if (existing.panel.hasAttribute('data-minimized')) existing.minimize.click();
      activate(category, true);
      return;
    }
    const panel = document.createElement('section');
    panel.className = 'aero-window aero-glass';
    panel.style.setProperty('--tint', palette[category]);
    panel.style.left = Math.max(0, Math.min(root.clientWidth - 360, root.clientWidth * .16 + windows.size * 24)) + 'px';
    panel.style.top = Math.min(120, 24 + windows.size * 18) + 'px';
    const header = document.createElement('header');
    header.className = 'aero-title';
    header.tabIndex = -1;
    const title = document.createElement('strong');
    title.id = 'aero-title-' + category;
    title.textContent = category + ' — ' + monthName(month) + ' 2027';
    panel.setAttribute('aria-labelledby', title.id);
    const controls = document.createElement('div');
    controls.className = 'aero-controls';
    const minimize = button('−', () => {
      const collapsed = panel.toggleAttribute('data-minimized');
      if (collapsed) panel.removeAttribute('data-maximized');
      minimize.textContent = collapsed ? '+' : '−';
      minimize.setAttribute('aria-label', (collapsed ? 'Restore ' : 'Minimize ') + category);
      maximize.setAttribute('aria-label', 'Maximize ' + category);
    }, 'Minimize ' + category);
    const maximize = button('□', () => {
      panel.removeAttribute('data-minimized');
      minimize.textContent = '−';
      minimize.setAttribute('aria-label', 'Minimize ' + category);
      const enlarged = panel.toggleAttribute('data-maximized');
      maximize.setAttribute('aria-label', (enlarged ? 'Restore ' : 'Maximize ') + category);
    }, 'Maximize ' + category);
    minimize.classList.add('aero-window-controls');
    maximize.classList.add('aero-window-controls');
    function closeWindow() {
      windows.get(category)?.music?.dispose();
      windows.delete(category);
      panel.remove();
      selectTop(opener);
    }
    controls.append(minimize, maximize, button('×', closeWindow, 'Close ' + category));
    header.append(title, controls);
    const body = document.createElement('div');
    body.className = 'aero-body';
    panel.dataset.category = category;
    const library = document.createElement('div');
    library.className = 'archive-library';
    const add = button('+ Add Record', () => showRecord(category));
    const mute = button(sound ? 'Sound on' : 'Sound off', () => {
      sound = !sound;
      desk.querySelectorAll('[data-aero-sound]').forEach(control => {
        control.textContent = sound ? 'Sound on' : 'Sound off';
        control.setAttribute('aria-pressed', String(sound));
      });
    });
    mute.dataset.aeroSound = '';
    mute.setAttribute('aria-pressed', String(sound));
    const toolbar = document.createElement('div');
    toolbar.className = 'archive-toolbar';
    toolbar.append(add, mute);
    body.append(toolbar, library);
    const grip = document.createElement('button');
    grip.type = 'button';
    grip.className = 'aero-resize';
    grip.setAttribute('aria-label', 'Resize window proportionally');
    grip.title = 'Drag to resize';
    panel.append(header, body, grip);
    panel.addEventListener('pointerdown', () => { if (active !== category) activate(category); });
    panel.addEventListener('focusin', () => { if (active !== category) activate(category); });
    windowGeometry(panel, header, grip, category);
    desk.append(panel);
    const entry = { panel, header, minimize, library };
    windows.set(category, entry);
    if (category === 'Music') {
      toolbar.hidden = true;
      entry.music = createMusicWindow({
        container: library, monthKey: monthKey(), records: musicRecords, add: () => showRecord('Music'),
        edit: record => showRecord('Music', record), close: closeWindow,
        remove: record => {
          if (!window.confirm('Delete “' + record.title + '” from this month?')) return false;
          if (!persist(saved.map(item => item.id === record.id ? { ...item, deleted: true } : item))) {
            window.alert('Could not delete the track from browser storage.');
            return false;
          }
          return true;
        },
        readRating: (track, defaultRating = 0) => {
          const matches = musicRecords().filter(item => sameTrack(item, track));
          const stored = matches.find(item => item.id === track.id) || matches.find(item => Object.hasOwn(item, 'rating'));
          const rating = stored ? stored.rating : track.rating;
          return rating === undefined ? defaultRating : Number(rating) || 0;
        },
        rateTrack: (track, rating) => {
          const matches = new Set(musicRecords().filter(item => sameTrack(item, track)));
          return persist(matches.size
            ? saved.map(item => matches.has(item) ? { ...item, rating } : item)
            : [...saved, { ...track, type:'Music', monthKey:monthKey(), rating }]);
        },
        importTrack: track => !musicRecords().some(item => item.spotifyId === track.spotifyId) &&
          persist([...saved, { ...track, id: crypto.randomUUID(), type:'Music', monthKey:monthKey() }]),
        readRanks: () => {
          try {
            const ranks = JSON.parse(localStorage.getItem(musicRankKey + monthKey()));
            if (Array.isArray(ranks) && ranks.length === 3) {
              const available = new Set(musicRecords().map(record => record.id));
              return ranks.map(id => available.has(id) ? id : '');
            }
          } catch {}
          return ['', '', ''];
        },
        saveRanks: ranks => {
          try { localStorage.setItem(musicRankKey + monthKey(), JSON.stringify(ranks)); return true; }
          catch { return false; }
        }
      });
    }
    renderLibrary(category);
    activate(category, true);
  }

  function element(tag, text, className) {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    if (className) node.className = className;
    return node;
  }

  function persist(next) {
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
      saved = next;
      return true;
    } catch {
      return false;
    }
  }

  function renderLibrary(category, filter = '') {
    const entry = windows.get(category);
    if (entry?.music) { entry.music.render(); return; }
    const container = entry?.library;
    if (!container) return;
    const records = saved.filter(item => item.type === category && item.monthKey === monthKey() &&
      !item.deleted && (!filter || (item.status || 'Reading') === filter));
    container.replaceChildren();
    if (category === 'Book') {
      const tabs = element('div', '', 'archive-tabs');
      for (const name of ['All statuses', ...bookStatuses]) {
        const value = name === 'All statuses' ? '' : name;
        const tab = button(name, () => renderLibrary(category, value));
        tab.setAttribute('aria-pressed', String(filter === value));
        tabs.append(tab);
      }
      container.append(tabs);
    }
    if (!records.length) {
      container.append(element('p', filter ? 'No books in this status.' : 'No records saved for this month.'));
      return;
    }
    const collection = element('div', '', 'archive-collection');
    records.forEach(record => {
      const card = element('button', '', 'archive-card');
      card.type = 'button';
      card.dir = 'auto';
      if (category !== 'Memo') {
        const cover = element('span', '', 'archive-art');
        if (record.coverUrl && /^data:image\/(png|jpeg|webp|gif);base64,/i.test(record.coverUrl)) {
          const image = element('img');
          image.alt = '';
          image.src = record.coverUrl;
          cover.append(image);
        }
        card.append(cover);
      }
      const copy = element('span', '', 'archive-copy');
      copy.append(element('strong', record.title));
      const subtitle = category === 'Memo' ? record.note : record.creator || record.date;
      if (subtitle) copy.append(element('span', subtitle));
      if (category === 'Movie' && record.rating) copy.append(element('span', record.rating + ' / 5'));
      if (category === 'Book') copy.append(element('span', record.status || 'Reading'));
      card.append(copy);
      card.onclick = () => showDetail(category, record, filter);
      collection.append(card);
    });
    container.append(collection);
  }

  function showDetail(category, record, filter) {
    const container = windows.get(category).library;
    const detail = element('article', '', 'archive-entry');
    detail.dir = 'auto';
    detail.append(button('Back', () => renderLibrary(category, filter)), element('h3', record.title));
    if (record.creator) detail.append(element('p', record.creator));
    if (record.date) detail.append(element('p', record.date));
    if (record.coverUrl && /^data:image\/(png|jpeg|webp|gif);base64,/i.test(record.coverUrl)) {
      const image = element('img');
      image.alt = record.title;
      image.src = record.coverUrl;
      detail.append(image);
    }
    if (record.note) detail.append(element('p', record.note));
    if (/^https?:\/\//i.test(record.link || '')) {
      const link = element('a', category === 'Movie' ? 'Open Trailer' : category === 'Music' ? 'Open Track' : 'Open Link');
      link.href = record.link;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      detail.append(link);
    }
    detail.append(button('Edit', () => showRecord(category, record)),
      button('Delete', () => {
        if (!window.confirm('Delete this record?')) return;
        if (!persist(saved.map(item => item.id === record.id ? { ...item, deleted: true } : item))) {
          notice.textContent = 'Could not update browser storage.';
          return;
        }
        renderLibrary(category, filter);
      }));
    container.replaceChildren(detail);
    detail.querySelector('button').focus();
  }

  function showRecord(category, record) {
    editor = { category, record };
    form.reset();
    byId('aeroRecordTitle').textContent = record ? 'Edit ' + category : 'Add ' + category;
    byId('aeroStatus').textContent = '';
    const fields = byId('archiveFields');
    fields.replaceChildren();
    for (const [name, label, type = 'text'] of fieldsByType[category]) {
      const wrapper = element('label', label);
      const input = element(type === 'select' ? 'select' : 'input');
      input.name = name;
      if (type === 'select') bookStatuses.forEach(status => input.add(new Option(status, status)));
      else input.type = type;
      if (type === 'file') {
        input.accept = 'image/png,image/jpeg,image/webp,image/gif';
        input.required = category === 'Image' && !record?.coverUrl;
      } else input.value = record?.[name] || (type === 'select' ? bookStatuses[0] : '');
      if (type === 'number') {
        input.min = 1;
        input.max = name === 'rating' ? 5 : name === 'year' ? 2100 : 86400;
        if (name === 'duration') input.value = record?.durationMs ? Math.round(record.durationMs / 1000) : '';
      }
      wrapper.append(input);
      fields.append(wrapper);
    }
    form.elements.title.value = record?.title || '';
    form.elements.note.value = record?.note || '';
    form.elements.date.min = monthKey() + '-01';
    form.elements.date.max = monthKey() + '-' + daysInMonth();
    form.elements.date.value = record?.date || '';
    dialog.showModal();
    form.elements.title.focus();
  }

  form.onsubmit = async event => {
    event.preventDefault();
    const request = editor;
    const fields = new FormData(form);
    const title = fields.get('title').trim();
    const status = byId('aeroStatus');
    const file = fields.get('image');
    const link = String(fields.get('link') || '').trim();
    if (!title || (link && !/^https?:\/\//i.test(link))) {
      status.textContent = 'Enter a title and use an HTTP or HTTPS link.';
      return;
    }
    if (file?.size && (file.size > 1500000 || !/^image\/(png|jpeg|webp|gif)$/.test(file.type))) {
      status.textContent = 'Choose a PNG, JPEG, WebP, or GIF under 1.5 MB.';
      return;
    }
    const save = form.querySelector('button:not([type])');
    save.disabled = true;
    try {
      let coverUrl = request.record?.coverUrl || null;
      if (file?.size) coverUrl = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });
      if (editor !== request || !dialog.open) return;
      const record = { ...request.record, id: request.record?.id || crypto.randomUUID(), type: request.category,
        monthKey: monthKey(), title, coverUrl, date: fields.get('date') || null,
        note: fields.get('note'), creator: fields.get('creator') || '', link,
        status: fields.get('status') || '', rating: Number(fields.get('rating')) || null };
      if (request.category === 'Music') {
        record.durationMs = Number(fields.get('duration')) * 1000 || null;
        record.year = fields.get('year') || '';
        record.genre = fields.get('genre') || '';
        record.youtubeLink = String(fields.get('youtubeLink') || '').trim();
      }
      const next = request.record ? saved.map(item => item.id === record.id ? record : item) : [...saved, record];
      if (!persist(next)) {
        status.textContent = 'Browser storage is full or unavailable.';
        return;
      }
      dialog.close();
      notice.textContent = 'Record saved.';
      renderLibrary(request.category);
    } catch {
      status.textContent = 'Could not read or save the record.';
    } finally {
      save.disabled = false;
    }
  };

  byId('aeroCancel').onclick = () => dialog.close();
  root.addEventListener('click', async event => {
    if (!sound || !event.target.closest('button') || !window.AudioContext) return;
    try {
      context ||= new AudioContext();
      if (context.state === 'suspended') await context.resume();
      const tone = context.createOscillator();
      const gain = context.createGain();
      const now = context.currentTime;
      tone.frequency.setValueAtTime(530, now);
      tone.frequency.exponentialRampToValueAtTime(820, now + 0.09);
      gain.gain.setValueAtTime(0.055, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
      tone.connect(gain).connect(context.destination);
      tone.start(now);
      tone.stop(now + 0.16);
    } catch {}
  });

  window.addEventListener('resize', () => {
    if (root.hidden) return;
    for (const { panel } of windows.values()) {
      if (panel.hidden || panel.hasAttribute('data-maximized')) continue;
      if (!panel.hasAttribute('data-positioned')) continue;
      const {offsetWidth:width, offsetHeight:height} = panel;
      if (!panel.hasAttribute('data-minimized') && width && height) {
        const scale = Math.min(1, root.clientWidth / width, root.clientHeight / height);
        if (scale < 1) {
          panel.style.width = width * scale + 'px';
          if (panel.dataset.category !== 'Music') panel.style.height = height * scale + 'px';
        }
      }
      placeWindow(panel, panel.offsetLeft, panel.offsetTop);
    }
  });

  function reset() {
    if (dialog.open) dialog.close();
    for (const item of windows.values()) item.music?.dispose();
    desk.replaceChildren();
    windows.clear();
    active = null;
    z = 0;
    root.hidden = true;
  }

  root.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !dialog.open && active) {
      event.preventDefault();
      windows.get(active)?.header.querySelector('.aero-controls button:last-child')?.click();
    }
  });

  return {
    reset,
    open(category, nextMonth, opener) {
      if (category !== 'Music') return;
      if (month !== nextMonth) reset();
      month = nextMonth;
      root.hidden = false;
      notice.textContent = '';
      launch(category, opener);
    },
    activeCategory() {
      return root.hidden ? null : active;
    }
  };
}
