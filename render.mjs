// Optional offline export for an approved local file. No shell, URL or overwrite.
import { spawnSync } from 'node:child_process';
import { statSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { plan_clip } from './scenarios.mjs';
const src = resolve(process.argv[2] || 'dawn.mp4');
if (!/\.(mp4|mov|webm)$/i.test(src) || !statSync(src).isFile())
  throw Error('仅支持本地 MP4 / MOV / WebM');
const spec = JSON.parse(readFileSync(process.argv[3] || 'clip.json', 'utf8'));
const probe = spawnSync(
  'ffprobe',
  [
    '-v',
    'error',
    '-protocol_whitelist',
    'file',
    '-format_whitelist',
    'mov,matroska,webm',
    '-show_entries',
    'format=duration',
    '-of',
    'csv=p=0',
    src,
  ],
  { encoding: 'utf8' },
);
if (probe.status !== 0) throw Error('检查 FFprobe 和源视频');
const { start, seconds, width, height, mute } = plan_clip({ ...spec, duration: Number(probe.stdout) });
const out = spawnSync(
  'ffmpeg',
  [
    '-hide_banner',
    '-loglevel',
    'error',
    '-n',
    '-protocol_whitelist',
    'file',
    '-format_whitelist',
    'mov,matroska,webm',
    '-ss',
    String(start),
    '-i',
    src,
    '-t',
    String(seconds),
    '-vf',
    `scale=${width}:${height}:force_original_aspect_ratio=increase,crop=${width}:${height},setsar=1`,
    '-c:v',
    'libx264',
    '-pix_fmt',
    'yuv420p',
    ...(mute ? ['-an'] : ['-c:a', 'aac']),
    '-movflags',
    '+faststart',
    'cut.mp4',
  ],
  { stdio: 'inherit' },
);
if (out.status !== 0) throw Error('检查 FFmpeg、源视频或 cut.mp4 是否已存在');
console.log('cut.mp4');
