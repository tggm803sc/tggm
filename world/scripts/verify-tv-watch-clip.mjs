// Run off-device in a trusted review job. No uploads, model calls or writes.
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { realpath, stat } from 'node:fs/promises';
import { extname, resolve } from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const exec = promisify(execFile);
const hex40 = /^[a-f0-9]{40}$/;
const hex64 = /^[a-f0-9]{64}$/;
const maxBytes = 24 * 1024 * 1024;
const same = (a,b) => a.dev===b.dev && a.ino===b.ino && a.size===b.size && a.mtimeMs===b.mtimeMs && a.ctimeMs===b.ctimeMs;
async function verify(file, sourceSha, reviewSha, sequence, title, publishedAt) {
  if (!hex40.test(sourceSha) || !hex64.test(reviewSha) || !Number.isSafeInteger(sequence) || sequence <= 0
      || typeof title !== 'string' || !title.trim() || title.length > 100 || /[\x00-\x1f\x7f]/.test(title)
      || !Number.isSafeInteger(publishedAt) || publishedAt < 1) throw Error('invalid-review-input');
  const path = await realpath(resolve(file));
  const first = await stat(path);
  if (!first.isFile() || first.size <= 0 || first.size > maxBytes || extname(path).toLowerCase() !== '.mp4') throw Error('invalid-media-file');
  const hash=createHash('sha256');
  let bytes=0, header=null;
  for await (const part of createReadStream(path)) {
    if (!header) header=part.subarray(0,12);
    bytes+=part.length;
    if(bytes>maxBytes) throw Error('invalid-media-file');
    hash.update(part);
  }
  const digest=hash.digest('hex');
  if(digest!==reviewSha) throw Error('checksum-mismatch');
  let metadata;
  try {
    const {stdout}=await exec('ffprobe',['-v','error','-protocol_whitelist','file','-show_entries',
      'format=format_name,duration:stream=codec_type,codec_name,width,height,pix_fmt,avg_frame_rate',
      '-of','json',path], {timeout:10000,maxBuffer:65536});
    metadata=JSON.parse(stdout);
  } catch (_) { throw Error('unreadable-media-format'); }
  const v=metadata.streams?.[0], duration=Number(metadata.format?.duration);
  const [frames,ticks]=String(v?.avg_frame_rate).split('/').map(Number);
  const fps=frames/ticks;
  if (!header || header.subarray(4,8).toString('ascii')!=='ftyp' || !new Set(['isom','iso2','mp41','mp42','avc1','M4V ']).has(header.subarray(8,12).toString('ascii'))
      || !metadata.format?.format_name?.split(',').includes('mp4') || metadata.streams?.length!==1
      || v?.codec_type!=='video' || v.codec_name!=='h264' || v.pix_fmt!=='yuv420p'
      || !Number.isInteger(v.width) || !Number.isInteger(v.height) || v.width<2 || v.height<2 || v.width>1280 || v.height>720
      || !Number.isFinite(duration) || duration<1 || duration>180 || !Number.isFinite(fps) || fps<=0 || fps>30)
    throw Error('unsupported-tv-media-format');
  if (!same(first,await stat(path))) throw Error('media-changed-during-verification');
  return { schema:1,status:'ready',verified:true,sequence,title,sourceSha,mediaSha256:digest,file:'clips/'+digest+'.mp4',publishedAt };
}

try {
  const [file,sourceSha,approvedMediaSha,sequence,title]=process.argv.slice(2);
  const ready=await verify(file,sourceSha,approvedMediaSha,Number(sequence),title,Date.now());
  console.log(JSON.stringify(ready));
} catch (error) {
  const known=new Set(['invalid-review-input','invalid-media-file','checksum-mismatch','unreadable-media-format','unsupported-tv-media-format','media-changed-during-verification']);
  console.error(known.has(error.message) ? error.message : 'verification-input-unavailable');
  process.exitCode=1;
}
