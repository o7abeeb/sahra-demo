// Turns the Blender open movies into the demo server's media, served by GitHub Pages from docs/:
//   docs/media/<slug>/index.m3u8 + seg000.ts…  (720p H.264/AAC HLS, fixed 6 s segments so live channels can loop them)
//   docs/media/<slug>/poster.jpg (600x900) and backdrop.jpg (1280x720)
//   worker/src/catalog.json  (titles, credits and every segment's duration, read by the Worker)
//
//   node scripts/prepare.mjs <folder with the downloaded originals>
// Needs ffmpeg/ffprobe on PATH. Originals: https://download.blender.org (see FILMS below).
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, '$1')), '..');
const src = process.argv[2];
if (!src) throw new Error('usage: node scripts/prepare.mjs <originals folder>');

const BF = '(c) Blender Foundation | www.blender.org';
export const FILMS = [
  { slug: 'big-buck-bunny', file: 'big_buck_bunny_720p_h264.mov', title: 'Big Buck Bunny', year: 2008, genre: 'Animation, Comedy',
    director: 'Sacha Goedegebure', credit: `${BF} | CC BY 3.0`,
    plot: 'A giant, gentle rabbit takes revenge on three bullying rodents in a sunny forest. An open movie by the Blender Foundation.' },
  { slug: 'sintel', file: 'Sintel.2010.720p.mkv', title: 'Sintel', year: 2010, genre: 'Animation, Fantasy',
    director: 'Colin Levy', credit: `${BF} | CC BY 3.0`,
    plot: 'A lonely young woman searches the world for the baby dragon she once rescued. An open movie by the Blender Foundation.' },
  { slug: 'tears-of-steel', file: 'tears_of_steel_720p.mov', title: 'Tears of Steel', year: 2012, genre: 'Science Fiction',
    director: 'Ian Hubert', credit: `${BF} | CC BY 3.0`,
    plot: 'In a future Amsterdam, a group of scientists tries to save the world from destructive robots. An open movie by the Blender Foundation.' },
  { slug: 'elephants-dream', file: 'elephantsdream-720-h264-st-aac.mov', title: 'Elephants Dream', year: 2006, genre: 'Animation, Surreal',
    director: 'Bassam Kurdali', credit: `${BF} | CC BY 2.5`,
    plot: 'Two men explore a strange, endless machine with very different ideas of what it is. The first open movie by the Blender Foundation.' },
  { slug: 'caminandes-llamigos', file: 'caminandes_gran_dillama.mp4', title: 'Caminandes: Gran Dillama', year: 2013, genre: 'Animation, Comedy',
    director: 'Pablo Vazquez', credit: `${BF} | CC BY 3.0`,
    plot: 'Koro the llama tries everything to reach the grass on the other side of an electric fence. A Blender Foundation short.' },
];

const SEG = 6;
const ff = (args) => execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...args], { stdio: 'inherit' });

const catalog = [];
for (const f of FILMS) {
  const input = path.join(src, f.file);
  const out = path.join(root, 'docs/media', f.slug);
  if (!fs.existsSync(path.join(out, 'index.m3u8'))) {
    if (!fs.existsSync(input)) { console.log('skipping (no original yet):', f.file); continue; }
    fs.rmSync(out, { recursive: true, force: true });
    fs.mkdirSync(out, { recursive: true });
    console.log('encoding', f.title);
    ff(['-i', input, '-map', '0:v:0', '-map', '0:a:0',
      '-vf', 'scale=1280:720:force_original_aspect_ratio=decrease,pad=1280:720:(ow-iw)/2:(oh-ih)/2,fps=24,format=yuv420p',
      '-c:v', 'libx264', '-profile:v', 'main', '-level', '4.0', '-preset', 'slow', '-crf', '24', '-maxrate', '1800k', '-bufsize', '3600k',
      '-force_key_frames', `expr:gte(t,n_forced*${SEG})`, '-sc_threshold', '0',
      '-c:a', 'aac', '-b:a', '128k', '-ac', '2', '-ar', '48000',
      '-f', 'hls', '-hls_time', String(SEG), '-hls_playlist_type', 'vod', '-hls_segment_filename', path.join(out, 'seg%03d.ts'),
      path.join(out, 'index.m3u8')]);
    ff(['-ss', '00:01:10', '-i', input, '-frames:v', '1', '-vf', 'scale=1280:720:force_original_aspect_ratio=increase,crop=1280:720', '-q:v', '4', path.join(out, 'backdrop.jpg')]);
    ff(['-ss', '00:01:10', '-i', input, '-frames:v', '1', '-vf', 'scale=-2:900,crop=600:900', '-q:v', '4', path.join(out, 'poster.jpg')]);
  }
  const m3u8 = fs.readFileSync(path.join(out, 'index.m3u8'), 'utf8');
  const segs = [...m3u8.matchAll(/#EXTINF:([\d.]+),\s*\n(\S+)/g)].map((m) => [m[2], Number(m[1])]);
  const duration = Math.round(segs.reduce((a, s) => a + s[1], 0));
  const { file, ...meta } = f;
  catalog.push({ ...meta, duration, segments: segs });
  console.log(f.title, segs.length, 'segments,', duration, 's');
}
fs.writeFileSync(path.join(root, 'worker/src/catalog.json'), JSON.stringify(catalog));
console.log('wrote worker/src/catalog.json');
