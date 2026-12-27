const spotifyCatalog = (() => {
  const key = 'web-calendar-spotify';
  const redirect = () => location.origin + location.pathname;
  function read(name) {
    try {
      const legacy = sessionStorage.getItem(key + name);
      if (name !== 'token') return JSON.parse(legacy);
      const saved = localStorage.getItem(key + name);
      if (saved) return JSON.parse(saved);
      if (legacy) {
        localStorage.setItem(key + name, legacy);
        sessionStorage.removeItem(key + name);
      }
      return JSON.parse(legacy);
    } catch {
      try { return JSON.parse(sessionStorage.getItem(key + name)); } catch { return null; }
    }
  }
  function store(name, value) {
    const data = JSON.stringify(value);
    if (name === 'token') {
      try {
        localStorage.setItem(key + name, data);
        sessionStorage.removeItem(key + name);
        return;
      } catch {}
    }
    sessionStorage.setItem(key + name, data);
  }
  function random() {
    return Array.from(crypto.getRandomValues(new Uint8Array(32)), b => b.toString(16).padStart(2, '0')).join('');
  }
  async function connect(clientId) {
    if (location.protocol !== 'https:' && location.hostname !== '127.0.0.1')
      throw Error('Open the site using HTTPS or http://127.0.0.1 to connect.');
    if (!/^[a-f0-9]{32}$/i.test(clientId)) throw Error('Enter your Spotify app Client ID.');
    const verifier = random(), state = random();
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
    const challenge = btoa(String.fromCharCode(...new Uint8Array(digest))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    store('request', { state, verifier, clientId });
    const params = new URLSearchParams({client_id:clientId, response_type:'code', redirect_uri:redirect(),
      state, scope:'user-read-playback-state user-modify-playback-state', code_challenge_method:'S256', code_challenge:challenge});
    location.assign('https://accounts.spotify.com/authorize?' + params);
  }
  async function token(params, clientId) {
    const response = await fetch('https://accounts.spotify.com/api/token', {
      method:'POST', body:new URLSearchParams({...params, client_id:clientId})
    });
    if (!response.ok) {
      const reason = await response.json().catch(() => ({}));
      if (params.grant_type === 'refresh_token' && reason.error === 'invalid_grant') {
        localStorage.removeItem(key + 'token');
        sessionStorage.removeItem(key + 'token');
        throw Error('Spotify authorization expired or was revoked. Reconnect through Add New Music.');
      }
      throw Error('Spotify authorization failed. Check the Client ID and redirect URI.');
    }
    const result = await response.json();
    const previous = read('token');
    store('token', { ...result, refresh_token:result.refresh_token || previous?.refresh_token,
      scope:result.scope || previous?.scope, clientId, expires:Date.now() + result.expires_in * 1000 });
    return result.access_token;
  }
  let message = '';
  const ready = (async () => {
    const params = new URLSearchParams(location.search), code = params.get('code');
    if (!code && !params.has('error')) return;
    const attempt = read('request');
    if (!attempt) return;
    history.replaceState(null, '', location.pathname + location.hash);
    sessionStorage.removeItem(key + 'request');
    if (params.get('state') !== attempt.state || !code) {
      message = 'Spotify connection was canceled or could not be verified.';
      return;
    }
    try {
      await token({grant_type:'authorization_code', code, redirect_uri:redirect(), code_verifier:attempt.verifier}, attempt.clientId);
    } catch (error) { message = error.message; }
  })();
  async function get(path, access) {
    const response = await fetch('https://api.spotify.com/v1/' + path, {headers:{Authorization:'Bearer ' + access}});
    if (!response.ok) throw Error('Spotify request failed (' + response.status + '). Check your app access or reconnect.');
    return response.json();
  }
  let refreshing;
  async function accessToken() {
    await ready;
    const session = read('token');
    if (!session) throw Error('Connect Spotify through Add New Music first.');
    if (Date.now() + 15000 < session.expires) return session.access_token;
    refreshing ||= token({grant_type:'refresh_token',refresh_token:session.refresh_token},session.clientId)
      .finally(() => { refreshing = null; });
    return refreshing;
  }

  let targetDevice;
  async function playback(path, body) {
    await ready;
    const session = read('token');
    if (session && !['user-read-playback-state','user-modify-playback-state'].every(scope => session.scope?.split(' ').includes(scope))) {
      await connect(session.clientId);
      return false;
    }
    const access = await accessToken();
    async function findDevice() {
      const { devices = [] } = await get('me/player/devices', access);
      const web = devices.filter(device => device.id && !device.is_restricted &&
        /web player|웹 플레이어/i.test(device.name || ''));
      const device = web.find(candidate => candidate.is_active) || (web.length === 1 ? web[0] : null);
      if (!device) throw Error(web.length > 1
        ? 'Start playback in the Spotify web player tab you want to use, then try again.'
        : 'Open Spotify Web Player and play a track there first.');
      return device.id;
    }

    const separator = path.includes('?') ? '&' : '?';
    const send = deviceId => fetch('https://api.spotify.com/v1/me/player/' + path + separator +
      new URLSearchParams({ device_id:deviceId }), {
      method:'PUT', headers:{ Authorization:'Bearer ' + access, 'Content-Type':'application/json' },
      ...(body ? { body:JSON.stringify(body) } : {})
    });
    const wasCached = Boolean(targetDevice);
    targetDevice ||= await findDevice();
    let response = await send(targetDevice);
    if (response.status === 404 && wasCached) {
      targetDevice = await findDevice();
      response = await send(targetDevice);
    }
    if (response.status === 404) throw Error('Open Spotify and start playback on a device, then try again.');
    if (response.status === 403) throw Error('Spotify playback requires Premium and an authorized playback device.');
    if (!response.ok) throw Error('Spotify playback request failed (' + response.status + ').');
    return true;
  }

  const genreCache = new Map();
  const obscureGenre = /^(music|unknown|other|unclassified|various|genre unavailable)$/i;
  const firstGenre = value => String(value || '').split(/[,;]/).map(part => part.trim())
    .find(part => part && !obscureGenre.test(part)) || '';
  const normalize = value => String(value || '').normalize('NFKC').toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, '');

  function appleSearch(term, country) {
    return new Promise(resolve => {
      const nonce = random();
      const frame = document.createElement('iframe');
      frame.hidden = true;
      frame.setAttribute('sandbox', 'allow-scripts');
      const endpoint = new URL('https://itunes.apple.com/search');
      endpoint.search = new URLSearchParams({term, country, media:'music',entity:'song',limit:'12',callback:'appleGenre'});
      const receive = event => {
        if (event.source !== frame.contentWindow || event.data?.nonce !== nonce) return;
        finish(event.data.results);
      };
      const finish = results => {
        clearTimeout(timer);
        window.removeEventListener('message', receive);
        frame.remove();
        resolve(Array.isArray(results) ? results : []);
      };
      const timer = setTimeout(() => finish(), 3500);
      window.addEventListener('message', receive);
      const url = endpoint.href.replaceAll('&', '&amp;');
      frame.srcdoc = '<script>function appleGenre(data){parent.postMessage({nonce:"' + nonce +
        '",results:data.results},"*")}</script><script src="' + url + '"></script>';
      document.body.append(frame);
    });
  }

  async function appleGenre(track) {
    const artist = track.artists?.[0]?.name;
    const title = track.name;
    if (!artist || !title) return '';
    const convertTitle = value => {
      const normalized = normalize(value);
      return normalize(artist) === 'kanaboon' && normalized === 'silhouette' ? 'シルエット' : normalized;
    };
    const candidates = await Promise.all(['US','JP','KR'].map(country => appleSearch(title + ' ' + artist, country)));
    const exact = candidates.flat().filter(item =>
      convertTitle(item.trackName) === convertTitle(title) &&
      normalize(item.artistName) === normalize(artist) && firstGenre(item.primaryGenreName));
    exact.sort((a,b) => Math.abs((a.trackTimeMillis || 0) - (track.duration_ms || 0)) -
      Math.abs((b.trackTimeMillis || 0) - (track.duration_ms || 0)));
    return firstGenre(exact[0]?.primaryGenreName);
  }

  async function resolveGenre(track) {
    const session = read('token');
    if (session && track.artists?.[0]?.id) {
      try {
        const artist = await get('artists/' + encodeURIComponent(track.artists[0].id), await accessToken());
        const genre = firstGenre(artist.genres?.[0]);
        if (genre) return genre;
      } catch {}
    }
    try { return await appleGenre(track); } catch { return ''; }
  }

  return {
    connect, redirect, ready, message:()=>message, connected:()=>Boolean(read('token')),
    play: id => playback('play', { uris:['spotify:track:' + id] }),
    pause: () => playback('pause'),
    resume: () => playback('play'),
    volume: percent => playback('volume?volume_percent=' + percent),
    async track(id) {
      return get('tracks/' + encodeURIComponent(id), await accessToken());
    },
    async webPlayback() {
      if (!targetDevice) return null;
      const access = await accessToken();
      const response = await fetch('https://api.spotify.com/v1/me/player', { headers:{Authorization:'Bearer ' + access} });
      if (!response.ok || response.status === 204) return null;
      const value = await response.json();
      return value.device?.id === targetDevice && value.item?.type === 'track' ? value : null;
    },
    async search(query) {
      const access = await accessToken();
      const results = await get('search?' + new URLSearchParams({q:query,type:'track',limit:'8'}),access);
      return (results.tracks?.items || []).filter(Boolean);
    },
    genre(track) {
      const cacheKey = track.id || track.name + '|' + track.artists?.[0]?.name;
      if (!genreCache.has(cacheKey)) {
        const search = resolveGenre(track).then(genre => {
          if (!genre) genreCache.delete(cacheKey);
          return genre;
        });
        genreCache.set(cacheKey, search);
      }
      return genreCache.get(cacheKey);
    }
  };
})();
