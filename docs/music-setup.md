# Music archive

## Local preview

Open index.html for manual entry, monthly Library, Top3, and Spotify playback controls. Music links open in a new tab. To search Spotify, serve the output directory on an explicit loopback address.

```sh
python3 -m http.server 8000 --bind 127.0.0.1
```

Run this command from the outputs directory and open http://127.0.0.1:8000/index.html. Local browser data is scoped by origin, so a file URL and the loopback URL have separate records.

## Spotify

Register http://127.0.0.1:8000/index.html in the Spotify app's Redirect URIs. For a deployed site use its exact HTTPS page URL. Open Music → Library → Add New Music, enter the app Client ID and connect. Use accounts authorized by the app's Spotify access mode. Client secrets are unnecessary. Genre is read from the primary artist when Spotify supplies it, and can be entered manually.

## Browser acceptance checks

- Switch between Now Playing, Library, and Top3 and check the SVG chrome on each tab.
- Open Spotify on a Premium account and start playback on an active device. Click a sample or saved track and test play/pause and volume. If prompted, reconnect to grant playback permission.
- In Top3, click each bubble to select a track. Verify collision and wall bounce, rank persistence, and independent rankings for different months. Uploaded covers use spherical distortion. Spotify covers retain their original shape.
- With Spotify access configured, connect and import a result. Confirm metadata, cover, source link, and any missing genre fallback.
