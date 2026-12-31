# 2027 Web Calendar

A retro desktop calendar with monthly artwork, private personal events, and a music archive.

Open the deployed site or serve this folder locally.

```sh
python3 -m http.server 8000 --bind 127.0.0.1
```

Open http://127.0.0.1:8000/index.html for local testing. Events and listening records are stored in the current browser profile. Storage is separate for local and deployed URLs.

See [Monthly music setup](docs/music-setup.md) for the playlist and Listening Log.

The public build lists the same monthly selections and opens a music service in a new tab. Verified catalog entries link directly to the track or official soundtrack playlist. Other entries open an exact-title search. The public build does not host the local audio files.
