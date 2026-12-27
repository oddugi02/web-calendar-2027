function createMusicWindow({ container, records, add, edit, remove, importTrack, rateTrack, readRating, readRanks, saveRanks, close, monthKey }) {
  let tab = 0, selected, sourceRecord, libraryScroll = 0;
  let playing = false, busy = false, volumeLevel = 43;
  let playerStatus = '';
  let currentTrack, pollTimer, disposed = false;
  const matchedTracks = new Map();
  const examples = [
    ['Frutiger Aero','inuyasha'], ['Candy Pink Magic Hole Flip Phone','KiiiKiii'],
    ['Runaway','AURORA','d_HlPboLRL8'], ['this is what falling in love feels like','JVKE','BOyO8sZOaOQ'], ['シルエット','KANA-BOON','dMLNw_yzaFM']
  ].map(([title, creator, youtubeId], index) => ({ id:monthKey + '-example-' + index, title, creator, youtubeId }));
  const names = ['Now Playing', 'Library', 'Top3'];
  const duration = seconds => Number.isFinite(seconds)
    ? Math.floor(seconds / 60) + ':' + String(Math.floor(seconds % 60)).padStart(2, '0') : '—';
  const make = (tag, text, cls) => {
    const item = document.createElement(tag);
    if (text) item.textContent = text;
    if (cls) item.className = cls;
    return item;
  };
  const button = (label, action, cls) => {
    const item = make('button', label, cls);
    item.type = 'button';
    item.onclick = action;
    return item;
  };
  function spot(parent, label, x, y, w, h, action) {
    const item = button('', action, 'music-spot');
    item.setAttribute('aria-label', label);
    for (const [name, value] of Object.entries({left:x/591.11,top:y/552.05,width:w/591.11,height:h/552.05})) item.style[name] = value * 100 + '%';
    parent.append(item);
    return item;
  }
  const coverUrl = track => track?.coverUrl && /^(data:image\/(png|jpeg|webp|gif);base64,|https:\/\/i\.scdn\.co\/image\/)/i.test(track.coverUrl) ? track.coverUrl : '';
  function cover(track, cls = '') {
    const src = coverUrl(track);
    if (!src) return make('span', '', cls + ' music-empty-cover');
    const image = make('img', '', cls);
    image.src = src;
    image.alt = '';
    if (!track.spotifyId) return image;
    const link = make('a', '', 'music-cover-link');
    link.href = track.link;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.setAttribute('aria-label', 'Open cover track on Spotify');
    link.append(image);
    return link;
  }
  function spotifyBadge() {
    const logo = make('img', '', 'music-spotify-logo');
    logo.src = 'assets/spotify-logo.svg';
    logo.alt = 'Spotify';
    return logo;
  }
  const titleOf = track => {
    const japaneseTitle = /^kana[- ]?boon$/i.test(track.creator?.trim() || '') &&
      /^(silhouette|シルエット)$/i.test(track.title.trim());
    return (japaneseTitle ? 'シルエット' : track.title) + (track.explicit ? ' [E]' : '');
  };
  function ratingDisplay(track, defaultRating = 0) {
    const rating = readRating(track, defaultRating);
    const strip = make('span', '', 'music-rating-preview');
    strip.setAttribute('role', 'img');
    strip.setAttribute('aria-label', rating ? rating + ' of 5 stars' : 'Not rated');
    for (let star = 1; star <= 5; star++) {
      const icon = make('img');
      icon.alt = '';
      icon.src = 'assets/music-star-' + (star <= rating ? 'filled' : 'empty') + '.svg';
      strip.append(icon);
    }
    return strip;
  }

  function controlTab(next) {
    if (next < 0 || next >= names.length || tab === next) return;
    tab = next;
    render();
  }
  function libraryOrder(tracks) {
    const titleKey = track => titleOf(track).normalize('NFKC').toLowerCase().replace(/ \[e\]$/, '');
    const exampleRows = examples.map(example => tracks.find(item => item.id === example.id ||
      (titleKey(item) === titleKey(example) && (item.creator || '').toLowerCase() === example.creator.toLowerCase())) || example);
    return [...exampleRows, ...tracks.filter(track => !exampleRows.some(example => example.id === track.id))];
  }

  async function action(command, update) {
    if (busy) return;
    busy = true;
    playerStatus = '';
    try {
      if (await command()) update();
    } catch (error) {
      playerStatus = error.message;
    } finally {
      busy = false;
      render();
    }
  }

  function render() {
    if (!container.isConnected) return;
    const tracks = records();
    const visibleTracks = libraryOrder(tracks);
    if (!visibleTracks.some(track => track.id === selected)) selected = tracks[0]?.id || examples[0].id;
    const track = currentTrack || visibleTracks.find(item => item.id === selected);
    const frame = make('div', '', 'music-frame');
    const art = make('img', '', 'music-background');
    art.src = tab === 0 ? 'assets/music-21' + (currentTrack ? '-live' : '') + '-interactive-controls.svg' :
      tab === 2 ? 'assets/music-23-background-controls.svg' : 'assets/music-22-controls.svg';
    art.alt = '';
    frame.append(art);
    spot(frame, 'Close Music', 521, 21, 46, 46, close);
    const back = spot(frame, 'Previous tab', 40, 93, 27, 27, () => controlTab(tab - 1));
    const forward = spot(frame, 'Next tab', 77, 93, 27, 27, () => controlTab(tab + 1));
    back.classList.add('music-tab-arrow');
    forward.classList.add('music-tab-arrow');
    back.disabled = tab === 0;
    forward.disabled = tab === names.length - 1;
    frame.tabIndex = -1;
    frame.onkeydown = event => {
      if (!['ArrowLeft','ArrowRight'].includes(event.key) || event.target.matches('input, select, textarea')) return;
      event.preventDefault();
      const next = Math.max(0, Math.min(2, tab + (event.key === 'ArrowRight' ? 1 : -1)));
      controlTab(next);
      container.querySelector('.music-tab[aria-pressed="true"]')?.focus();
    };
    names.forEach((name, index) => {
      const item = spot(frame, name, [133, 263, 388][index], 90, 125, 44, () => controlTab(index));
      item.classList.add('music-tab');
      item.setAttribute('aria-pressed', String(index === tab));
    });
    const content = make('div', '', 'music-content');
    content.setAttribute('aria-label', names[tab] + ' records');
    const feedback = make('div', playerStatus, 'music-feedback music-playback-status');
    feedback.setAttribute('role', 'status');
    frame.append(feedback);
    const details = make('dialog', '', 'music-records-dialog');
    details.setAttribute('aria-label', names[tab] + ' records');
    const closeDetails = button('Close Records', () => details.close(), 'aero-gel');
    details.append(closeDetails, content);
    details.onkeydown = event => { if (event.key === 'Escape') event.stopPropagation(); };
    const openDetails = () => { if (!details.open) details.showModal(); };
    spot(frame, 'Stop Spotify playback', 177, 489, 32, 32,
      () => action(spotifyCatalog.pause, () => { playing = false; }));
    const orderIndex = visibleTracks.findIndex(item => item.id === selected ||
      (currentTrack?.spotifyId && item.spotifyId === currentTrack.spotifyId));
    const previous = visibleTracks[orderIndex - 1];
    const next = visibleTracks[orderIndex + 1];
    spot(frame, 'Previous track', 218, 489, 38, 32, () => playTrack(previous)).disabled = !previous;
    const transport = spot(frame, playing ? 'Stop playback' : 'Play track', 273, 484, 48, 44, () => {
      if (playing) action(spotifyCatalog.pause, () => { playing = false; });
      else if (sourceRecord === selected) action(spotifyCatalog.resume, () => { playing = true; });
      else if (track) playTrack(track);
    });
    const transportIcon = make('img', '', 'music-transport-icon');
    transportIcon.alt = '';
    transportIcon.src = 'assets/music-transport-' + (playing ? 'stop' : 'play') + '.svg';
    transport.append(transportIcon);
    spot(frame, 'Next track', 337, 489, 38, 32, () => playTrack(next)).disabled = !next;
    const volume = make('input', '', 'music-volume');
    volume.type = 'range';
    volume.min = 0; volume.max = 100; volume.step = 1; volume.value = volumeLevel;
    volume.setAttribute('aria-label', 'Spotify volume');
    volume.onchange = () => {
      const value = Number(volume.value);
      action(() => spotifyCatalog.volume(value), () => { volumeLevel = value; });
    };
    frame.append(volume);
    if (tab === 0) {
      nowPlaying(content, track);
      if (currentTrack) frame.append(liveMetadata(currentTrack));
      spot(frame, 'Open track details', 54, 167, 480, 150, openDetails);
      if (track) for (let star = 1; star <= 5; star++) {
        const rating = readRating(track);
        const hit = spot(frame, 'Set ' + star + ' stars', 324.7 + (star-1)*25.62, 328, 25, 25, () => {
          const nextRating = rating === star ? null : star;
          if (rateTrack(track, nextRating)) {
            if (currentTrack?.id === track.id) currentTrack.rating = nextRating;
            render();
            container.querySelectorAll('.music-rating-star')[star-1]?.focus();
          }
        });
        hit.classList.add('music-rating-star');
        hit.setAttribute('aria-pressed', String(star <= rating));
        const icon = make('img', '', 'music-star-image');
        icon.alt = '';
        icon.src = 'assets/music-star-' + (star <= rating ? 'filled' : 'empty') + '.svg';
        hit.append(icon);
      }
    }
    if (tab === 1) {
      library(content, tracks);
      const viewport = make('div', '', 'music-library-scroll');
      viewport.tabIndex = 0;
      viewport.setAttribute('aria-label', 'Library tracks');
      const sheet = make('div', '', 'music-library-sheet');
      const artwork = make('img', '', 'music-library-sheet-art');
      artwork.alt = '';
      artwork.src = 'assets/music-22-controls.svg';
      sheet.append(artwork);
      examples.forEach((example, index) => {
        const item = visibleTracks[index];
        const row = button('', () => playTrack(item), 'music-library-sample');
        row.style.top = index * 20 + '%';
        row.setAttribute('aria-label', 'Play ' + example.title);
        const strip = ratingDisplay(item, [4, 4, 5, 4, 5][index]);
        strip.classList.add('music-example-rating');
        row.append(strip);
        sheet.append(row);
      });
      viewport.append(sheet);
      visibleTracks.slice(examples.length).forEach((item, index) => {
        viewport.append(savedTrackRow(item, examples.length + index + 1));
      });
      const addRow = button('', () => { searchView(content); openDetails(); }, 'music-inline-add');
      addRow.setAttribute('aria-label', 'Add New Music');
      const addArt = make('img', '', 'music-inline-add-art');
      addArt.src = 'assets/music-22-controls.svg';
      addArt.alt = '';
      addRow.append(addArt);
      viewport.append(addRow);
      viewport.onscroll = () => { libraryScroll = viewport.scrollTop; };
      frame.append(viewport);
      requestAnimationFrame(() => { viewport.scrollTop = libraryScroll; });
      spot(frame, 'Open saved tracks', 15, 134, 102, 29, openDetails);
    }
    if (tab === 2) {
      frame.append(content);
      drawTop(content, tracks);
    }
    container.replaceChildren(frame, details);
  }

  function savedTrackRow(track, number) {
    const row = button('', () => playTrack(track), 'music-inline-track');
    row.setAttribute('aria-label', 'Play ' + titleOf(track));
    const svg = 'http://www.w3.org/2000/svg';
    const art = document.createElementNS(svg, 'svg');
    art.setAttribute('viewBox', '15.49 193.5 559 29.895');
    art.setAttribute('aria-hidden', 'true');
    const icon = document.createElementNS(svg, 'image');
    for (const [key, value] of Object.entries({ x:100.7, y:199.92, width:12.8, height:15.64,
      href:'assets/music-library-file.png' })) icon.setAttribute(key, value);
    art.append(icon);
    const fields = [[number,76.5,20],[titleOf(track),139.29,119],
      [track.creator || '—',263.61,57],[duration(track.durationMs / 1000),325.93,52]];
    const labels = fields.map(([value,x,width]) => {
      const text = document.createElementNS(svg, 'text');
      for (const [key, setting] of Object.entries({
        transform:'translate(' + x + ' 211.8) scale(.49 1)',
        'font-family':"FrutigerLTStd-Bold, 'Frutiger LT Std'",
        'font-weight':'700', 'font-size':'13.05', fill:'#000', stroke:'#fff', 'stroke-width':'.17'
      })) text.setAttribute(key, setting);
      text.textContent = value;
      art.append(text);
      return [text,String(value),width / .49];
    });
    const stars = ratingDisplay(track);
    stars.classList.add('music-example-rating');
    row.append(art, stars);
    const fit = () => {
      if (!row.isConnected) return;
      const segmenter = new Intl.Segmenter(undefined, {granularity:'grapheme'});
      for (const [label,value,width] of labels) {
        label.textContent = value;
        if (label.getComputedTextLength() <= width) continue;
        const letters = Array.from(segmenter.segment(value), part => part.segment);
        let lo = 0, hi = letters.length;
        const shorten = count => letters.slice(0,count).join('').trimEnd() + '...';
        while (lo < hi) {
          const mid = Math.ceil((lo+hi)/2);
          label.textContent = shorten(mid);
          if (label.getComputedTextLength() <= width) lo = mid;
          else hi = mid-1;
        }
        label.textContent = shorten(lo);
      }
    };
    requestAnimationFrame(fit);
    document.fonts?.ready.then(fit);
    return row;
  }

  function liveMetadata(track) {
    const namespace = 'http://www.w3.org/2000/svg';
    const layer = document.createElementNS(namespace, 'svg');
    layer.setAttribute('viewBox', '0 0 591.11 552.05');
    layer.setAttribute('class', 'music-live-metadata');
    layer.setAttribute('role', 'img');
    const values = [
      [titleOf(track), 325.93, 212.45, 33.12, .43, '#000', 119],
      [duration(track.durationMs / 1000), 451.08, 208.62, 17.64, .28, '#000', 46],
      [track.creator || 'Unknown artist', 326.21, 247.16, 26.74, .35, '#000', 204],
      [track.genre || '', 326.03, 274.94, 18.78, .25, '#808080', 204],
      [track.year || 'Release year unavailable', 326.23, 298.22, 18.78, .25, '#808080', 204]
    ];
    layer.setAttribute('aria-label', values.map(([value]) => value).join(', '));
    const fitted = values.map(([value, x, y, size, strokeWidth, fill, width]) => {
      const text = document.createElementNS(namespace, 'text');
      text.setAttribute('transform', 'translate(' + x + ' ' + y + ') scale(.49 1)');
      text.setAttribute('font-family', "FrutigerLTStd-Bold, 'Frutiger LT Std'");
      text.setAttribute('font-weight', '700');
      text.setAttribute('font-size', size);
      text.setAttribute('fill', fill);
      text.setAttribute('stroke', '#fff');
      text.setAttribute('stroke-width', strokeWidth);
      text.setAttribute('stroke-miterlimit', '1');
      text.textContent = value;
      layer.append(text);
      return [text, value, width / .49];
    });
    function fitLabels() {
      if (!layer.isConnected) return;
      const segmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
      for (const [text, value, width] of fitted) {
        text.textContent = value;
        if (text.getComputedTextLength() <= width) continue;
        const clusters = Array.from(segmenter.segment(value), part => part.segment);
        let start = 0;
        let end = clusters.length;
        const shortened = count => clusters.slice(0, count).join('').trimEnd() + '...';
        while (start < end) {
          const middle = Math.ceil((start + end) / 2);
          text.textContent = shortened(middle);
          if (text.getComputedTextLength() <= width) start = middle;
          else end = middle - 1;
        }
        text.textContent = shortened(start);
      }
    }
    requestAnimationFrame(fitLabels);
    document.fonts?.ready.then(fitLabels);
    return layer;
  }

  function fromSpotify(raw, base = {}, genre = '') {
    return { ...base, id:base.id || 'spotify-' + raw.id, spotifyId:raw.id, title:raw.name,
      creator:raw.artists.map(item => item.name).join(', '), durationMs:raw.duration_ms,
      year:raw.album?.release_date?.slice(0,4) || '', genre:genre || base.genre || '',
      coverUrl:raw.album?.images?.[0]?.url || base.coverUrl, link:raw.external_urls?.spotify || base.link,
      explicit:raw.explicit };
  }

  async function syncPlayback() {
    if (disposed || busy || tab !== 0 || document.hidden) return;
    const prior = currentTrack;
    try {
      const state = await spotifyCatalog.webPlayback();
      if (!state || disposed || busy || prior !== currentTrack) return;
      if (state.item.id === currentTrack?.spotifyId) {
        if (playing !== state.is_playing) {
          playing = state.is_playing;
          if (!container.querySelector('dialog[open]')) render();
        }
        return;
      }
      const base = records().find(item => item.spotifyId === state.item.id);
      const genre = base?.genre || await spotifyCatalog.genre(state.item);
      if (disposed || busy || prior !== currentTrack) return;
      currentTrack = fromSpotify(state.item, base, genre);
      selected = sourceRecord = currentTrack.id;
      playing = state.is_playing;
      if (!container.querySelector('dialog[open]')) render();
    } catch {}
  }

  function playTrack(track) {
    const directId = typeof track.spotifyId === 'string' && /^[A-Za-z0-9]{22}$/.test(track.spotifyId)
      ? track.spotifyId : null;
    const linkId = /^https:\/\/open\.spotify\.com\/(?:intl-[a-z-]+\/)?track\/([A-Za-z0-9]{22})(?:[?#]|$)/i.exec(track.link || '')?.[1];
    let raw = matchedTracks.get(track.id);
    let id = directId || linkId || raw?.id;
    if (!spotifyCatalog.connected()) {
      const url = id ? 'https://open.spotify.com/track/' + id :
        'https://open.spotify.com/search/' + encodeURIComponent([track.title,track.creator].filter(Boolean).join(' '));
      window.open(url, '_blank', 'noopener,noreferrer');
      currentTrack = track;
      selected = track.id;
      sourceRecord = null;
      playing = false;
      if (tab !== 0) controlTab(0);
      else render();
      return;
    }
    const normalize = value => String(value || '').normalize('NFKC').toLowerCase()
      .replace(/[^\p{L}\p{N}]/gu,'');
    action(async () => {
      if (!id) {
        const query = 'track:' + track.title.replaceAll('"','') +
          (track.creator ? ' artist:' + track.creator.replaceAll('"','') : '');
        const matches = await spotifyCatalog.search(query);
        raw = matches.find(item => (normalize(item.name) === normalize(track.title) ||
          (track.title === 'シルエット' && normalize(item.name) === 'silhouette')) &&
          (!track.creator || item.artists.some(artist => normalize(artist.name) === normalize(track.creator))));
        if (!raw?.id) throw Error('No exact match. Select the official track through Add New Music.');
        id = raw.id;
        matchedTracks.set(track.id, raw);
      }
      return spotifyCatalog.play(id);
    }, () => {
      currentTrack = raw ? fromSpotify(raw, track) : { ...track, spotifyId:id };
      selected = sourceRecord = track.id;
      playing = true;
      if (tab !== 0) controlTab(0);
      pollTimer ||= setInterval(syncPlayback, 10000);
      const played = currentTrack;
      if (!raw || !played.genre) {
        void (async () => {
          try {
            raw ||= await spotifyCatalog.track(id);
            const genre = played.genre || await spotifyCatalog.genre(raw);
            if (disposed || currentTrack !== played) return;
            currentTrack = fromSpotify(raw, track, genre);
            if (tab === 0 && !container.querySelector('dialog[open]')) render();
          } catch {}
        })();
      }
    });
  }

  function nowPlaying(content, track) {
    content.classList.add('music-now');
    if (!track) {
      content.append(make('p', 'No tracks saved for this month.'), button('Add New Music', () => controlTab(1)));
      return;
    }
    const info = make('div');
    const title = make('h3', titleOf(track));
    title.dir = 'auto';
    info.append(title, make('p', track.creator || 'Unknown artist'),
      make('p', [duration(track.durationMs / 1000), track.year, track.genre || ''].filter(Boolean).join(' · ')));
    if (track.note) info.append(make('p', track.note));
    if (/^https?:\/\//i.test(track.link || '')) {
      const link = make('a', track.spotifyId ? 'Open in Spotify' : 'Open Track Link');
      link.href = track.link; link.target = '_blank'; link.rel = 'noopener noreferrer';
      if (track.spotifyId) link.prepend(spotifyBadge());
      info.append(link);
    }
    info.append(button('Open in Spotify', () => playTrack(track)));
    if (records().some(item => item.id === track.id)) {
      info.append(button('Edit', () => edit(track)), button('Delete', () => {
        if (remove(track)) render();
      }));
    }
    content.append(cover(track, 'music-now-cover'), info);
  }

  function library(content, tracks) {
    content.classList.add('music-library');
    tracks.forEach((track, index) => {
      const row = make('div', '', 'music-track-row');
      const num = make('span', String(index + 1));
      const pick = button(titleOf(track), () => playTrack(track));
      pick.dir = 'auto';
      const deleteTrack = button('Delete', () => {
        if (!remove(track)) return;
        render();
        container.querySelector('[aria-label="Open saved tracks"]')?.click();
        const list = container.querySelector('.music-records-dialog[open]');
        const remaining = list?.querySelectorAll('.music-delete-track');
        const focusTarget = remaining?.[Math.min(index, remaining.length - 1)] || list?.querySelector('button');
        focusTarget?.focus();
      }, 'music-delete-track');
      deleteTrack.setAttribute('aria-label', 'Delete ' + track.title);
      const titleCell = make('span', '', 'music-track-title');
      titleCell.append(pick, ratingDisplay(track));
      row.append(num, cover(track, 'music-track-cover'), titleCell, make('span', track.creator || '—'),
        make('span', duration(track.durationMs / 1000)), deleteTrack);
      content.append(row);
    });
    if (tracks.some(track => track.spotifyId)) content.append(spotifyBadge());
    content.append(button('Add New Music', () => searchView(content)), button('Add Manually', add));
  }

  function searchView(content, chooseTrack) {
    content.replaceChildren();
    const status = make('p');
    status.setAttribute('role','status');
    content.append(status);
    const setup = make('form');
    const client = make('input');
    client.placeholder = 'Spotify app Client ID';
    client.setAttribute('aria-label','Spotify app Client ID');
    const connect = make('button', 'Connect Spotify');
    setup.append(client, connect, make('p', 'Redirect URI: ' + spotifyCatalog.redirect()));
    setup.onsubmit = async event => {
      event.preventDefault();
      try { await spotifyCatalog.connect(client.value.trim()); }
      catch (error) { status.textContent = error.message; }
    };
    const search = make('form');
    const query = make('input');
    query.type = 'search'; query.required = true;
    query.placeholder = 'Track or artist'; query.setAttribute('aria-label','Track or artist');
    search.append(query, make('button', 'Search'));
    const results = make('div');
    search.onsubmit = async event => {
      event.preventDefault();
      if (!spotifyCatalog.connected()) {
        setup.hidden = false;
        client.focus();
        return;
      }
      const submit = search.querySelector('button');
      submit.disabled = true;
      status.textContent = 'Searching…';
      results.replaceChildren();
      try {
        const tracks = await spotifyCatalog.search(query.value.trim());
        status.textContent = tracks.length ? '' : 'No tracks found.';
        for (const raw of tracks) {
          const track = {
            title:raw.name, creator:raw.artists.map(artist => artist.name).join(', '), durationMs:raw.duration_ms,
            year:raw.album?.release_date?.slice(0,4), coverUrl:raw.album?.images?.[0]?.url || null,
            spotifyId:raw.id, explicit:raw.explicit, link:raw.external_urls?.spotify
          };
          if (!track.link?.startsWith('https://open.spotify.com/track/')) continue;
          const row = make('div', '', 'music-search-row');
          const link = make('a', titleOf(track) + ' — ' + track.creator);
          link.href = track.link; link.target = '_blank'; link.rel = 'noopener noreferrer';
          const save = button(chooseTrack ? 'Select' : 'Add', async () => {
            save.disabled = true;
            let existing = records().find(item => item.spotifyId === track.spotifyId);
            if (!existing) {
              const genre = await spotifyCatalog.genre(raw);
              if (!content.isConnected) return;
              if (importTrack({ ...track, genre })) existing = records().find(item => item.spotifyId === track.spotifyId);
            }
            if (existing && chooseTrack) chooseTrack(existing.id);
            else if (existing) render();
            else { status.textContent = 'Could not save this track.'; save.disabled = false; }
          });
          row.append(cover(track, 'music-track-cover'), link, save);
          results.append(row);
        }
      } catch (error) { status.textContent = error.message; }
      finally { submit.disabled = false; }
    };
    setup.hidden = true;
    content.append(search, setup, results);
    spotifyCatalog.ready.then(() => {
      if (!content.isConnected) return;
      status.textContent = spotifyCatalog.message();
      query.focus();
    });
  }

  function drawTop(content, tracks) {
    content.classList.add('music-top');
    const ranks = readRanks();
    const boxes = [[139,207,212],[364,182,126],[109,148,76]];

    boxes.forEach(([x,y,size], index) => {
      const track = tracks.find(item => item.id === ranks[index]);
      const orb = button('', () => pickRank(index), 'music-source-orb');
      orb.setAttribute('aria-label', 'Rank ' + (index + 1) + (track ? ': ' + track.title : ': add music'));
      orb.style.left = x / 591.11 * 100 + '%';
      orb.style.top = y / 552.05 * 100 + '%';
      orb.style.width = size / 591.11 * 100 + '%';
      orb.style.height = size / 552.05 * 100 + '%';
      orb.style.animationDelay = (-index * 2.1) + 's';
      const surface = make('img', '', 'music-source-art');
      surface.alt = '';
      surface.src = 'assets/music-bubble-' + (index + 1) + '.svg';
      orb.append(surface);
      const art = coverUrl(track);
      if (art && !track.spotifyId) {
        const canvas = make('canvas', '', 'music-source-cover');
        canvas.width = canvas.height = 160;
        orb.append(canvas);
        const image = new Image();
        image.onload = () => warpCover(image, canvas);
        image.src = art;
      } else if (art) {
        const image = make('img', '', 'music-source-spotify-cover');
        image.alt = '';
        image.src = art;
        orb.append(image);
      }
      if (track) {
        const caption = make('span', '', 'music-source-caption');
        caption.append(make('strong', titleOf(track)), make('small', track.creator || ''), ratingDisplay(track));
        orb.append(caption);
      }
      content.append(orb);
    });

    function pickRank(index) {
      const picker = make('dialog', '', 'music-rank-picker music-records-dialog');
      const heading = make('h3', 'Add Music · No. ' + (index + 1));
      heading.id = 'music-rank-title';
      picker.setAttribute('aria-labelledby', heading.id);
      const region = make('div', '', 'music-library music-rank-search');
      const error = make('p');
      error.setAttribute('role', 'status');
      picker.append(heading, error, button('Close', () => picker.close(), 'aero-gel'));
      picker.append(region);
      function assign(id) {
        const next = ranks.map((old,i) => i === index ? id : old === id ? '' : old);
        if (!saveRanks(next)) { error.textContent = 'Could not save rank.'; return; }
        picker.close();
        render();
      }
      picker.onkeydown = event => { if (event.key === 'Escape') event.stopPropagation(); };
      picker.onclose = () => picker.remove();
      content.append(picker);
      searchView(region, assign);
      picker.showModal();
    }
  }

  function warpCover(image, canvas) {
    const ctx = canvas.getContext('2d', {willReadFrequently:true}), n=canvas.width;
    const side=Math.min(image.width,image.height);
    ctx.drawImage(image,(image.width-side)/2,(image.height-side)/2,side,side,0,0,n,n);
    const input=ctx.getImageData(0,0,n,n), output=ctx.createImageData(n,n);
    for(let y=0;y<n;y++) for(let x=0;x<n;x++){
      const u=(2*x+1)/n-1,v=(2*y+1)/n-1,r=Math.hypot(u,v);
      if(r>1) continue;
      const factor=r ? Math.asin(r)/(r*Math.PI/2) : 2/Math.PI;
      const sx=Math.min(n-1,Math.floor((u*factor+1)*n/2)),sy=Math.min(n-1,Math.floor((v*factor+1)*n/2));
      const dst=(y*n+x)*4,src=(sy*n+sx)*4;
      for(let c=0;c<4;c++) output.data[dst+c]=input.data[src+c];
    }
    ctx.putImageData(output,0,0);
  }

  return { render, focus() { container.querySelector('.music-frame')?.focus(); },
    dispose() { disposed = true; clearInterval(pollTimer); } };
}
