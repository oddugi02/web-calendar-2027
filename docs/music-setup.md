# Monthly music

The Music window has three tabs. **Now Playing** shows the current track. **Monthly Playlist** plays only audio bundled for the selected month. **Listening Log** stores user-entered track titles, artists, dates, and notes in the browser.

## Add monthly audio

1. Place the supplied audio files under `assets/audio/`, for example `assets/audio/2027-01/morning-light.mp3`.
2. Add a month entry to `monthly-playlists.js`. The list order determines previous/next playback.

```js
const monthlyPlaylists = Object.freeze({
  '2027-01': [
    { title: 'Morning Light', artist: 'Artist Name', file: 'assets/audio/2027-01/morning-light.mp3' }
  ]
});
```

Optional metadata are `genre`, `year`, and `duration` in seconds. Duration is also read from the file when available. Use simple ASCII filenames. A month with no entries shows an empty playlist.

Listening Log records remain local to the current browser profile and site URL. A record can be added, edited, or deleted independently of the monthly playlist.
