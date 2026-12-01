// Sahra demo server: a small Xtream Codes compatible API for store reviewers and testers.
// Content: Blender Foundation open movies (Creative Commons Attribution), served as HLS from GitHub Pages.
// Live channels loop one film each on a wall-clock schedule, so every viewer sees the same "live" position.
import catalog from './catalog.json';

const PASSWORD = 'sahra2026';
const USERS = new Set(['demo', ...Array.from({ length: 120 }, (_, i) => `tester${i + 1}`)]);
const WINDOW = 5; // segments in a live playlist

const LIVE_CATS = [{ category_id: '1', category_name: 'Movie Channels', parent_id: 0 }, { category_id: '2', category_name: 'Kids', parent_id: 0 }];
const VOD_CATS = [{ category_id: '10', category_name: 'Open Movies', parent_id: 0 }, { category_id: '11', category_name: 'Shorts', parent_id: 0 }];
const SERIES_CATS = [{ category_id: '20', category_name: 'Collections', parent_id: 0 }];
const isShort = (f) => f.duration < 300;
const CHANNEL_NAMES = { 'big-buck-bunny': 'Bunny TV', sintel: 'Sintel Channel', 'tears-of-steel': 'Steel Sci-Fi', 'elephants-dream': 'Dream Channel', 'caminandes-llamigos': 'Llama Kids' };

const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET, HEAD, OPTIONS' };
const json = (v, maxAge = 300) => new Response(JSON.stringify(v), { headers: { ...cors, 'content-type': 'application/json; charset=utf-8', 'cache-control': `public, max-age=${maxAge}` } });
const text = (body, type, maxAge = 0, status = 200) => new Response(body, { status, headers: { ...cors, 'content-type': type, 'cache-control': maxAge ? `public, max-age=${maxAge}` : 'no-cache' } });
const b64 = (s) => btoa(String.fromCharCode(...new TextEncoder().encode(s)));
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');

const film = (i) => catalog[i];
const liveId = (i) => 1 + i;
const vodId = (i) => 101 + i;
const epId = (i) => 301 + i;
const SERIES_ID = 201;

export default {
  async fetch(req, env) {
    if (req.method === 'OPTIONS') return new Response(null, { headers: cors });
    const url = new URL(req.url);
    const origin = (env.MEDIA_BASE || 'https://o7abeeb.github.io/sahra-demo/media').replace(/\/$/, '');
    const base = `${url.protocol}//${url.host}`;
    const q = url.searchParams;
    const p = url.pathname;
    const media = p.startsWith('/media/') ? origin : `${base}/media`;

    if (p === '/' || p === '') return text(home(base), 'text/html; charset=utf-8', 3600);
    // Media from the same origin as the playlists: Android's built-in HLS player refuses segments from another host.
    if (p.startsWith('/media/')) {
      const r = await fetch(media + p.slice(6), { cf: { cacheEverything: true, cacheTtl: 86400 } });
      const h = new Headers(r.headers);
      for (const [k, v] of Object.entries(cors)) h.set(k, v);
      h.set('cache-control', 'public, max-age=86400');
      return new Response(r.body, { status: r.status, headers: h });
    }
    if (p.startsWith('/img/logo/')) return text(logo(Number(p.slice(10).replace(/\D/g, ''))), 'image/svg+xml', 86400);

    const authed = (u, pw) => USERS.has(String(u || '').toLowerCase()) && pw === PASSWORD;

    if (p === '/player_api.php') {
      if (!authed(q.get('username'), q.get('password'))) return json({ user_info: { auth: 0 } }, 0);
      return json(api(q, base, media, url), 60);
    }
    if (p === '/get.php') {
      if (!authed(q.get('username'), q.get('password'))) return text('Unauthorized', 'text/plain', 0, 401);
      return text(m3u(base, q.get('username'), q.get('password'), media), 'audio/x-mpegurl; charset=utf-8', 300);
    }
    if (p === '/xmltv.php') {
      if (!authed(q.get('username'), q.get('password'))) return text('Unauthorized', 'text/plain', 0, 401);
      return text(xmltv(), 'application/xml; charset=utf-8', 300);
    }

    // /live|movie|series/<user>/<pass>/<id>.<ext>
    const m = p.match(/^\/(live|movie|series)\/([^/]+)\/([^/]+)\/(\d+)\.(\w+)$/);
    if (m) {
      const [, kind, u, pw, idStr, ext] = m;
      if (!authed(decodeURIComponent(u), decodeURIComponent(pw))) return text('Unauthorized', 'text/plain', 0, 401);
      const id = Number(idStr);
      const i = kind === 'live' ? id - 1 : kind === 'movie' ? id - 101 : id - 301;
      const f = film(i);
      if (!f) return text('Not found', 'text/plain', 0, 404);
      if (kind === 'live') {
        if (ext !== 'm3u8') return Response.redirect(`${base}/live/${u}/${pw}/${id}.m3u8`, 302);
        return text(livePlaylist(f, media), 'application/vnd.apple.mpegurl', 0);
      }
      return text(vodPlaylist(f, media), 'application/vnd.apple.mpegurl', 3600);
    }
    return text('Not found', 'text/plain', 0, 404);
  },
};

function api(q, base, media, url) {
  const action = q.get('action') || '';
  const cat = q.get('category_id');
  const byCat = (l) => (cat ? l.filter((x) => x.category_id === cat) : l);
  const now = Math.floor(Date.now() / 1000);
  switch (action) {
    case '':
      return {
        user_info: { username: q.get('username'), password: q.get('password'), message: 'Sahra demo server', auth: 1, status: 'Active',
          exp_date: String(now + 365 * 86400), is_trial: '1', active_cons: '0', created_at: '1764547200', max_connections: '4', allowed_output_formats: ['m3u8'] },
        server_info: { url: url.hostname, port: url.port || (url.protocol === 'https:' ? '443' : '80'), https_port: '443', server_protocol: url.protocol.replace(':', ''),
          rtmp_port: '0', timezone: 'UTC', timestamp_now: now, time_now: new Date().toISOString().slice(0, 19).replace('T', ' ') },
      };
    case 'get_live_categories': return LIVE_CATS;
    case 'get_vod_categories': return VOD_CATS;
    case 'get_series_categories': return SERIES_CATS;
    case 'get_live_streams':
      return byCat(catalog.map((f, i) => ({
        num: i + 1, name: CHANNEL_NAMES[f.slug] || f.title, stream_type: 'live', stream_id: liveId(i), stream_icon: `${base}/img/logo/${liveId(i)}.svg`,
        epg_channel_id: `sahra.${f.slug}`, added: '1764547200', category_id: f.slug === 'caminandes-llamigos' ? '2' : '1', custom_sid: '', tv_archive: 0, direct_source: '', tv_archive_duration: 0,
      })));
    case 'get_vod_streams':
      return byCat(catalog.map((f, i) => ({
        num: i + 1, name: f.title, stream_type: 'movie', stream_id: vodId(i), stream_icon: `${media}/${f.slug}/poster.jpg`, rating: '7.5', rating_5based: 3.8,
        added: String(1764547200 + i * 3600), category_id: isShort(f) ? '11' : '10', container_extension: 'm3u8', custom_sid: '', direct_source: '',
      })));
    case 'get_vod_info': {
      const i = Number(q.get('vod_id')) - 101;
      const f = film(i) || film(0);
      return {
        info: { name: f.title, o_name: f.title, movie_image: `${media}/${f.slug}/poster.jpg`, cover_big: `${media}/${f.slug}/poster.jpg`,
          backdrop_path: [`${media}/${f.slug}/backdrop.jpg`], plot: `${f.plot}\n\n${f.credit}`, description: f.plot, cast: 'Blender Foundation',
          director: f.director, genre: f.genre, releasedate: `${f.year}-01-01`, year: String(f.year), duration_secs: f.duration, duration: hms(f.duration), rating: '7.5', country: 'Netherlands' },
        movie_data: { stream_id: vodId(i), name: f.title, added: '1764547200', category_id: isShort(f) ? '11' : '10', container_extension: 'm3u8', custom_sid: '', direct_source: '' },
      };
    }
    case 'get_series':
      return byCat([{
        num: 1, name: 'Blender Open Movies', series_id: SERIES_ID, cover: `${media}/sintel/poster.jpg`,
        plot: 'The open movies of the Blender Foundation, released under Creative Commons licences.', cast: 'Blender Foundation', director: 'Various',
        genre: 'Animation', releaseDate: '2006-01-01', last_modified: '1764547200', rating: '8', rating_5based: 4, backdrop_path: [`${media}/sintel/backdrop.jpg`],
        youtube_trailer: '', episode_run_time: '10', category_id: '20',
      }]);
    case 'get_series_info':
      return {
        seasons: [{ season_number: 1, name: 'Season 1', episode_count: catalog.length, cover: `${media}/sintel/poster.jpg` }],
        info: { name: 'Blender Open Movies', cover: `${media}/sintel/poster.jpg`, plot: 'The open movies of the Blender Foundation, released under Creative Commons licences.',
          cast: 'Blender Foundation', director: 'Various', genre: 'Animation', releaseDate: '2006-01-01', rating: '8', backdrop_path: [`${media}/sintel/backdrop.jpg`], category_id: '20' },
        episodes: {
          1: catalog.map((f, i) => ({
            id: String(epId(i)), episode_num: i + 1, title: f.title, container_extension: 'm3u8', season: 1, added: '1764547200', custom_sid: '', direct_source: '',
            info: { movie_image: `${media}/${f.slug}/backdrop.jpg`, plot: `${f.plot}\n\n${f.credit}`, duration_secs: f.duration, duration: hms(f.duration), releasedate: `${f.year}-01-01` },
          })),
        },
      };
    case 'get_short_epg': {
      const i = Number(q.get('stream_id')) - 1;
      const limit = Math.min(Number(q.get('limit')) || 4, 20);
      return { epg_listings: film(i) ? schedule(i, now - 1, limit) : [] };
    }
    case 'get_simple_data_table': {
      const i = Number(q.get('stream_id')) - 1;
      const day = Math.floor(now / 86400) * 86400;
      return { epg_listings: film(i) ? schedule(i, day, 400).filter((e) => Number(e.start_timestamp) < day + 86400) : [] };
    }
    default: return [];
  }
}

/** Programmes of channel i: back-to-back runs of its film from the Unix epoch, starting with the one playing at time `from`. */
function schedule(i, from, count) {
  const f = film(i);
  const d = f.duration;
  let k = Math.floor(from / d);
  const out = [];
  for (let n = 0; n < count; n++, k++) {
    const s = k * d, e = s + d;
    out.push({
      id: String(k), epg_id: String(i + 1), title: b64(f.title), description: b64(`${f.plot} ${f.credit}`), lang: 'en',
      start: fmt(s), end: fmt(e), start_timestamp: String(s), stop_timestamp: String(e), channel_id: `sahra.${f.slug}`, has_archive: 0, now_playing: 0,
    });
  }
  return out;
}

/** Sliding-window live playlist: the film loops forever on the wall clock; a discontinuity marks each restart. */
function livePlaylist(f, media) {
  const segs = f.segments;
  const n = segs.length;
  const total = segs.reduce((a, s) => a + s[1], 0);
  const now = Date.now() / 1000;
  const loop = Math.floor(now / total);
  let t = now - loop * total;
  let idx = 0;
  while (idx < n - 1 && t >= segs[idx][1]) { t -= segs[idx][1]; idx++; }
  // Window ends at the segment currently "on air" (the newest finished one before it, to stay behind the live edge).
  const endAbs = loop * n + idx - 1;
  const startAbs = Math.max(0, endAbs - WINDOW + 1);
  const target = Math.ceil(Math.max(...segs.map((s) => s[1])));
  const disc = Math.floor(startAbs / n);
  const lines = ['#EXTM3U', '#EXT-X-VERSION:3', `#EXT-X-TARGETDURATION:${target}`, `#EXT-X-MEDIA-SEQUENCE:${startAbs}`, `#EXT-X-DISCONTINUITY-SEQUENCE:${disc}`];
  for (let a = startAbs; a <= endAbs; a++) {
    const j = a % n;
    if (j === 0 && a !== startAbs) lines.push('#EXT-X-DISCONTINUITY');
    lines.push(`#EXTINF:${segs[j][1].toFixed(3)},`, `${media}/${f.slug}/${segs[j][0]}`);
  }
  return lines.join('\n') + '\n';
}

function vodPlaylist(f, media) {
  const target = Math.ceil(Math.max(...f.segments.map((s) => s[1])));
  const lines = ['#EXTM3U', '#EXT-X-VERSION:3', `#EXT-X-TARGETDURATION:${target}`, '#EXT-X-MEDIA-SEQUENCE:0', '#EXT-X-PLAYLIST-TYPE:VOD'];
  for (const [name, dur] of f.segments) lines.push(`#EXTINF:${dur.toFixed(3)},`, `${media}/${f.slug}/${name}`);
  lines.push('#EXT-X-ENDLIST');
  return lines.join('\n') + '\n';
}

function m3u(base, u, pw, media) {
  const out = [`#EXTM3U url-tvg="${base}/xmltv.php?username=${u}&password=${pw}"`];
  catalog.forEach((f, i) => {
    out.push(`#EXTINF:-1 tvg-id="sahra.${f.slug}" tvg-name="${esc(CHANNEL_NAMES[f.slug])}" tvg-logo="${base}/img/logo/${liveId(i)}.svg" group-title="${f.slug === 'caminandes-llamigos' ? 'Kids' : 'Movie Channels'}",${CHANNEL_NAMES[f.slug]}`,
      `${base}/live/${u}/${pw}/${liveId(i)}.m3u8`);
  });
  catalog.forEach((f, i) => {
    out.push(`#EXTINF:-1 tvg-name="${esc(f.title)}" tvg-logo="${media}/${f.slug}/poster.jpg" group-title="${isShort(f) ? 'Shorts' : 'Open Movies'}",${f.title}`,
      `${base}/movie/${u}/${pw}/${vodId(i)}.m3u8`);
  });
  return out.join('\n') + '\n';
}

function xmltv() {
  const now = Math.floor(Date.now() / 1000);
  const x = ['<?xml version="1.0" encoding="UTF-8"?>', '<tv generator-info-name="Sahra demo">'];
  catalog.forEach((f) => x.push(`<channel id="sahra.${f.slug}"><display-name>${esc(CHANNEL_NAMES[f.slug])}</display-name></channel>`));
  catalog.forEach((f, i) => {
    const d = f.duration;
    for (let k = Math.floor((now - 6 * 3600) / d); k * d < now + 24 * 3600; k++) {
      x.push(`<programme start="${xt(k * d)}" stop="${xt((k + 1) * d)}" channel="sahra.${f.slug}"><title lang="en">${esc(f.title)}</title><desc lang="en">${esc(f.plot + ' ' + f.credit)}</desc></programme>`);
    }
  });
  x.push('</tv>');
  return x.join('\n');
}

function logo(id) {
  const f = film(id - 1);
  const name = f ? CHANNEL_NAMES[f.slug] : 'Sahra';
  const hue = (id * 67) % 360;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="225" viewBox="0 0 400 225"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="hsl(${hue},70%,45%)"/><stop offset="1" stop-color="hsl(${(hue + 40) % 360},70%,22%)"/></linearGradient></defs><rect width="400" height="225" rx="24" fill="url(#g)"/><text x="200" y="128" font-family="Arial, sans-serif" font-weight="700" font-size="40" fill="#fff" text-anchor="middle">${esc(name)}</text></svg>`;
}

function home(base) {
  return `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Sahra demo server</title>
<style>body{font:16px/1.6 system-ui,sans-serif;max-width:720px;margin:40px auto;padding:0 20px;color:#222}code{background:#f2f2f2;padding:2px 6px;border-radius:4px}</style>
<h1>Sahra demo server</h1>
<p>A test server for the <a href="https://sahratv.app">Sahra</a> IPTV player, for app store reviewers and testers. It speaks the Xtream Codes API.</p>
<ul><li>Server: <code>${base}</code></li><li>Usernames: <code>tester1</code> … <code>tester120</code></li><li>Password: <code>${PASSWORD}</code></li>
<li>M3U: <code>${base}/get.php?username=tester1&amp;password=${PASSWORD}&amp;type=m3u_plus</code></li></ul>
<h2>Content and credits</h2>
<p>All videos are open movies by the Blender Foundation (www.blender.org), used under Creative Commons Attribution licences:
Big Buck Bunny (CC BY 3.0), Sintel (CC BY 3.0), Tears of Steel (CC BY 3.0), Elephants Dream (CC BY 2.5) and Caminandes: Gran Dillama (CC BY 3.0).
They were re-encoded to 720p HLS; the "live" channels replay them on a loop.</p>`;
}

const pad = (n) => String(n).padStart(2, '0');
function fmt(s) { const d = new Date(s * 1000); return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`; }
function xt(s) { return fmt(s).replace(/[-: ]/g, '') + ' +0000'; }
function hms(s) { return `${pad(Math.floor(s / 3600))}:${pad(Math.floor(s / 60) % 60)}:${pad(s % 60)}`; }
