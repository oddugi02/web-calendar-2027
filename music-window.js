function createMusicWindow({ container, monthKey, records, add, edit, remove, close }) {
  const tabs = ['Now Playing', 'Monthly Playlist', 'Listening Log'];
  const isLocalTrack = track =>
    /^assets\/audio\/(?:[\w-]+\/)*[\w .()-]+\.(?:mp3|m4a|wav|ogg|flac|aac|opus)$/i.test(track?.file || '');
  const isExternalTrack = track => {
    try { return new URL(track?.link).protocol === 'https:'; } catch { return false; }
  };
  const playlist = (monthlyPlaylists[monthKey] || []).filter(track =>
    track && typeof track.title === 'string' && (isLocalTrack(track) || isExternalTrack(track)));
  const audio = document.createElement('audio');
  audio.preload = 'metadata';
  audio.volume = .43;
  let tab = 0, selected = 0, disposed = false, status = '';
  const scroll = [0, 0, 0];
  const elapsedTime = () => time(audio.currentTime).padStart(5, '0');
  const time = seconds => Number.isFinite(seconds)
    ? Math.floor(seconds / 60) + ':' + String(Math.floor(seconds % 60)).padStart(2, '0') : '—';
  const make = (tag, text, className) => {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    if (className) node.className = className;
    return node;
  };
  function button(label, action, className) {
    const node = make('button', label, className);
    node.type = 'button';
    node.onclick = action;
    return node;
  }
  function spot(frame, label, x, y, width, height, action) {
    const node = button('', action, 'music-spot');
    node.setAttribute('aria-label', label);
    Object.assign(node.style, {
      left: x / 591.11 * 100 + '%', top: y / 552.05 * 100 + '%',
      width: width / 591.11 * 100 + '%', height: height / 552.05 * 100 + '%'
    });
    frame.append(node);
    return node;
  }
  function changeTab(index, focus = false) {
    if (index < 0 || index >= tabs.length) return;
    tab = index;
    render();
    if (focus) container.querySelector('.music-frame')?.focus();
  }
  function play(index) {
    const track = playlist[index];
    if (!track || disposed) return;
    status = '';
    if (!isLocalTrack(track)) {
      window.open(track.link, '_blank', 'noopener,noreferrer');
      selected = index;
      render();
      return;
    }
    if (selected !== index || !audio.getAttribute('src')) audio.src = track.file;
    selected = index;
    audio.play().catch(error => {
      if (disposed || selected !== index || error.name === 'AbortError') return;
      status = 'Could not play this audio file.';
      render();
    });
    render();
  }
  function image(src, className) {
    const node = make('img', '', className);
    node.alt = '';
    node.src = src;
    return node;
  }
  function showPlayer(content) {
    const track = playlist[selected];
    if (!track) {
      content.append(make('p', 'No audio files are available for this month.'));
      return;
    }
    const svg = 'http://www.w3.org/2000/svg';
    const metadata = document.createElementNS(svg, 'svg');
    metadata.setAttribute('viewBox', '0 0 591.11 552.05');
    metadata.setAttribute('class', 'music-live-metadata');
    const labels = [
      [track.title,325.93,212.45,33.12,'.43','#000',119],
      [time(audio.duration),451.08,208.62,17.64,'.28','#000',46],
      [track.artist || 'Unknown artist',326.21,247.16,26.74,'.35','#000',204],
      [track.genre || '',326.03,274.94,18.78,'.25','#808080',204],
      [track.year || '',326.23,298.22,18.78,'.25','#808080',204]
    ];
    for (const [value,x,y,size,strokeWidth,color,width] of labels) {
      const text = document.createElementNS(svg, 'text');
      for (const [key,attr] of Object.entries({ transform:'translate('+x+' '+y+') scale(.49 1)',
        'font-family':"FrutigerLTStd-Bold, 'Frutiger LT Std'", 'font-size':size, 'font-weight':'700',
        fill:color, stroke:'#fff', 'stroke-width':strokeWidth })) text.setAttribute(key,attr);
      text.textContent = value;
      metadata.append(text);
      requestAnimationFrame(() => {
        if (!text.isConnected || text.getComputedTextLength()*.49 <= width) return;
        const letters = Array.from(String(value));
        do { letters.pop(); text.textContent = letters.join('').trimEnd()+'...'; }
        while (letters.length && text.getComputedTextLength()*.49 > width);
      });
    }
    content.append(metadata);
  }
  function trackRowArtwork(number, title, artist, detail) {
    const svg = 'http://www.w3.org/2000/svg';
    const art = document.createElementNS(svg, 'svg');
    art.setAttribute('viewBox', '15.49 193.5 559 29.895');
    art.setAttribute('aria-hidden', 'true');
    const icon = document.createElementNS(svg, 'image');
    for (const [key,value] of Object.entries({x:100.7,y:199.92,width:12.8,height:15.64,
      href:'assets/music-library-file.png'})) icon.setAttribute(key,value);
    art.append(icon);
    const fields = [[String(number),76.5,17],[title,139.29,119],
      [artist || '—',263.61,57],[detail,325.93,92]];
    for (const [value,x,width] of fields) {
      const label = document.createElementNS(svg, 'text');
      label.setAttribute('transform', 'translate(' + x + ' 211.8) scale(.49 1)');
      label.setAttribute('font-family', "FrutigerLTStd-Bold, 'Frutiger LT Std'");
      label.setAttribute('font-size', '13.05');
      label.setAttribute('font-weight', '700');
      label.setAttribute('fill', '#000');
      label.textContent = value;
      art.append(label);
      requestAnimationFrame(() => {
        if (!label.isConnected || label.getComputedTextLength() * .49 <= width) return;
        const letters = Array.from(value);
        do { letters.pop(); label.textContent = letters.join('').trimEnd() + '...'; }
        while (letters.length && label.getComputedTextLength() * .49 > width);
      });
    }
    return art;
  }

  function showPlaylist(content) {
    if (!playlist.length) content.append(make('p', 'No audio files are available for this month.'));
    playlist.forEach((track, index) => {
      const row = button('', () => play(index), 'monthly-playlist-row');
      row.setAttribute('aria-label', (isLocalTrack(track) ? 'Play ' : 'Open ') + track.title);
      row.setAttribute('aria-pressed', String(index === selected && !audio.paused));
      const length = index === selected && Number.isFinite(audio.duration) ? audio.duration : track.duration;
      const art = trackRowArtwork(index + 1, track.title, track.artist, time(length));
      row.append(art);
      content.append(row);
    });
  }
  function showLog(content) {
    const actions = make('div', '', 'monthly-log-actions');
    const recordButton = button('', add, 'monthly-record-button');
    recordButton.setAttribute('aria-label', 'Record a Song this Month');
    recordButton.append(image('assets/monthly-music-record-action.svg', 'monthly-record-art'));
    actions.append(recordButton);
    content.append(actions);
    const items = records();
    if (!items.length) content.append(make('p', 'No listening records for this month.'));
    items.forEach((record, index) => {
      const row = make('article', '', 'monthly-log-row');
      row.setAttribute('aria-label', [record.title,record.creator,record.date].filter(Boolean).join(', '));
      const line = make('div', '', 'monthly-log-line');
      line.append(trackRowArtwork(index + 1, record.title, record.creator, record.date || ''));
      const controls = make('div', '', 'monthly-log-controls');
      const editButton = button('Edit', () => edit(record), 'monthly-log-control');
      const deleteButton = button('Delete', () => {
        if (!remove(record)) return;
        render();
        container.querySelector('.monthly-log-actions button')?.focus();
      }, 'monthly-log-control');
      editButton.setAttribute('aria-label', 'Edit ' + record.title);
      deleteButton.setAttribute('aria-label', 'Delete ' + record.title);
      controls.append(editButton, deleteButton);
      line.append(controls);
      row.append(line);
      if (record.note) {
        const note = make('p', '', 'monthly-log-note');
        const text = make('span', record.note);
        text.dir = 'auto';
        note.append(text);
        row.append(note);
      }
      content.append(row);
    });
  }
  function render() {
    if (disposed || !container.isConnected) return;
    const focus = container.contains(document.activeElement) && document.activeElement?.getAttribute('aria-label');
    const frame = make('div', '', 'music-frame monthly-music-frame');
    frame.tabIndex = -1;
    const backgrounds = ['now', 'playlist', 'log'];
    frame.append(image('assets/monthly-music-' + backgrounds[tab] + '.svg', 'music-background'));
    if (tab === 2) frame.append(image('assets/monthly-music-log-breadcrumb.svg', 'monthly-log-breadcrumb'));
    spot(frame, 'Close Music', 521, 21, 46, 46, close);
    spot(frame, 'Previous tab', 40, 93, 27, 27, () => changeTab(tab - 1, true)).disabled = tab === 0;
    spot(frame, 'Next tab', 77, 93, 27, 27, () => changeTab(tab + 1, true)).disabled = tab === 2;
    tabs.forEach((label, index) => {
      const node = spot(frame, label, [133, 263, 388][index], 90, 125, 44, () => changeTab(index, true));
      node.setAttribute('aria-pressed', String(tab === index));
    });
    frame.onkeydown = event => {
      if (event.target.matches('input, textarea') || !['ArrowLeft','ArrowRight'].includes(event.key)) return;
      event.preventDefault();
      changeTab(tab + (event.key === 'ArrowRight' ? 1 : -1), true);
    };
    const content = make('div', '', 'monthly-music-content monthly-view-' + backgrounds[tab]);
    content.setAttribute('aria-label', tabs[tab]);
    content.tabIndex = 0;
    ([showPlayer, showPlaylist, showLog][tab])(content);
    if (status) {
      const alert = make('p', status);
      alert.setAttribute('role', 'status');
      content.prepend(alert);
    }
    const tabIndex = tab;
    content.onscroll = () => { scroll[tabIndex] = content.scrollTop; };
    frame.append(content);
    const stop = () => { if (audio.getAttribute('src')) { audio.pause(); audio.currentTime = 0; } };
    spot(frame, 'Stop', 177, 489, 32, 32, stop).disabled = !audio.getAttribute('src');
    spot(frame, 'Previous track', 218, 489, 38, 32, () => play(selected - 1)).disabled = selected < 1;
    const playing = !audio.paused && !audio.ended;
    const transportLabel = playing ? 'Stop playback' : playlist[selected] && !isLocalTrack(playlist[selected])
      ? 'Open track in new tab' : 'Play track';
    const transport = spot(frame, transportLabel, 271.78, 484.10, 48, 44,
      () => playing ? stop() : play(selected));
    transport.disabled = !playlist.length;
    transport.append(image('assets/music-transport-' + (playing ? 'stop' : 'play') + '.svg', 'music-transport-icon ' + (playing ? 'music-transport-stop' : 'music-transport-play')));
    spot(frame, 'Next track', 337, 489, 38, 32, () => play(selected + 1)).disabled = selected + 1 >= playlist.length;
    const svg = 'http://www.w3.org/2000/svg';
    const clock = document.createElementNS(svg, 'svg');
    clock.setAttribute('viewBox', '0 0 591.11 552.05');
    clock.setAttribute('class', 'monthly-music-clock');
    clock.setAttribute('aria-label', 'Elapsed time');
    const elapsed = document.createElementNS(svg, 'text');
    for (const [key, value] of Object.entries({
      class:'monthly-music-time', transform:'translate(51.62 510.05) scale(.5 1)',
      'font-family':"FrutigerLTStd-Bold, 'Frutiger LT Std'", 'font-size':'15.24',
      'font-weight':'700', stroke:'#fff', 'stroke-width':'.2', fill:'#000'
    })) elapsed.setAttribute(key,value);
    elapsed.textContent = elapsedTime();
    clock.append(elapsed);
    frame.append(clock);
    const volume = make('input', '', 'music-volume');
    volume.type = 'range'; volume.min = 0; volume.max = 100; volume.value = Math.round(audio.volume * 100);
    volume.setAttribute('aria-label', 'Volume');
    volume.disabled = !isLocalTrack(playlist[selected]);
    volume.oninput = () => { audio.volume = Number(volume.value) / 100; };
    frame.append(volume);
    container.replaceChildren(frame);
    content.scrollTop = scroll[tab];
    if (focus) [...frame.querySelectorAll('[aria-label]')].find(node =>
      node.getAttribute('aria-label') === focus)?.focus({preventScroll:true});
  }
  audio.onplay = audio.onpause = audio.onloadedmetadata = render;
  audio.ontimeupdate = () => {
    const elapsed = container.querySelector('.monthly-music-time');
    if (elapsed) elapsed.textContent = elapsedTime();
  };
  audio.onended = () => selected + 1 < playlist.length ? play(selected + 1) : render();
  return {
    render,
    focus() { container.querySelector('.music-frame')?.focus(); },
    dispose() {
      disposed = true;
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
    }
  };
}
