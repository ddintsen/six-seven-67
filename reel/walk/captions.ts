// Writes the film's words as text: the captions with their notes, and under them what each part of the film is
// (the line that stands at the foot of the film's left column).
//   node --experimental-strip-types reel/walk/captions.ts
// previews/reel/ gets SRT and VTT beside the film; public/media/ gets the VTT, which the site serves next to
// the film for readers who cannot watch it.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { CAPTIONS, SOURCES } from './film.ts';

const stamp = (t: number, sep: string) => {
  const ms = Math.round(t * 1000);
  const p = (n: number, w = 2) => String(n).padStart(w, '0');
  return `${p(Math.floor(ms / 3_600_000))}:${p(Math.floor(ms / 60_000) % 60)}:${p(Math.floor(ms / 1000) % 60)}${sep}${p(ms % 1000, 3)}`;
};
const clock = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
const cues = CAPTIONS.map(c => ({ from: c.from, to: c.to + 0.3, text: `${c.lines.join(' ')}\n${c.note}` }));
const parts = SOURCES.map(s => `${clock(s.from)} to ${clock(s.to)}: ${s.text}`).join('\n');
const srt = cues.map((c, i) => `${i + 1}\n${stamp(c.from, ',')} --> ${stamp(c.to, ',')}\n${c.text}\n`).join('\n');
const music = readFileSync('reel/walk/MUSIC.txt', 'utf8').trim();
const vtt = `WEBVTT\n\nNOTE\nWhat each part of the film is, as the film says on screen under its captions:\n${parts}\n\nNOTE\n${music}\n\n${cues.map(c => `${stamp(c.from, '.')} --> ${stamp(c.to, '.')}\n${c.text}\n`).join('\n')}`;
mkdirSync('previews/reel', { recursive: true });
writeFileSync('previews/reel/67-walkthrough.en.srt', srt);
writeFileSync('previews/reel/67-walkthrough.en.vtt', vtt);
mkdirSync('public/media', { recursive: true });
writeFileSync('public/media/67-walkthrough.en.vtt', vtt);
console.log(`${cues.length} captions, ${SOURCES.length} parts`);
