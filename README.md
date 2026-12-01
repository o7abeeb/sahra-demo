# Sahra demo server

A small Xtream Codes–compatible test server for the [Sahra](https://sahratv.app) IPTV player, used by app store
reviewers (Samsung TV Seller Office, Google Play) and testers. It is not part of the app and is not offered to users.

- Server: `https://demo.sahratv.app` (also `http://`)
- Usernames: `tester1` … `tester120` · Password: `sahra2026`
- M3U: `https://demo.sahratv.app/get.php?username=tester1&password=sahra2026&type=m3u_plus`

## How it works

- `docs/media/` is published by GitHub Pages: each film as 720p H.264/AAC HLS with 6-second segments, plus a poster
  and a backdrop. `node scripts/prepare.mjs <originals folder>` builds it with ffmpeg and writes `worker/src/catalog.json`.
- `worker/` is a Cloudflare Worker answering `player_api.php`, `get.php`, `xmltv.php` and the
  `/live|movie|series/<user>/<pass>/<id>.m3u8` stream URLs. Each live channel replays one film on a loop, positioned by
  the wall clock (a sliding-window playlist with a discontinuity at each restart), with a matching TV guide.

## Credits

All videos are open movies by the Blender Foundation, used under Creative Commons Attribution licences,
re-encoded to 720p HLS:

| Film | Licence |
| --- | --- |
| Big Buck Bunny (2008) | CC BY 3.0 — (c) copyright 2008, Blender Foundation / www.bigbuckbunny.org |
| Elephants Dream (2006) | CC BY 2.5 — (c) copyright 2006, Blender Foundation / Netherlands Media Art Institute / www.elephantsdream.org |
| Sintel (2010) | CC BY 3.0 — (c) copyright Blender Foundation / www.sintel.org |
| Tears of Steel (2012) | CC BY 3.0 — (c) copyright Blender Foundation / mango.blender.org |
| Caminandes: Gran Dillama (2013) | CC BY 3.0 — (c) copyright Blender Foundation / www.caminandes.com |

Originals: https://download.blender.org
