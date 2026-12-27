# 2027 Web Calendar

A retro desktop calendar with monthly artwork, private personal events, and a music archive.

Open the deployed site or serve this folder locally.

```sh
python3 -m http.server 8000 --bind 127.0.0.1
```

Open http://127.0.0.1:8000/index.html for local testing. Events, music records, and Top3 rankings are stored in the current browser profile. Storage is separate for local and deployed URLs.

See [Music setup](docs/music-setup.md) for Spotify app registration and playback requirements. The Spotify redirect URI must match the exact URL used to open the calendar.
