#!/usr/bin/env python3
"""Create a review-only recap from a pinned passing TGG World QA capture archive."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import struct
import subprocess
import tempfile
import time
from zipfile import ZipFile

SCENES = ('family-home', 'garage-main-street', 'interstate', 'apartment-2b', 'batch17-acceptance-studio')
ZIP_LIMIT = 8 * 1024 * 1024
IMAGE_LIMIT = 1500 * 1024
JSON_LIMIT = 256 * 1024
CLIP_LIMIT = 4 * 1024 * 1024

def digest(path):
    with path.open('rb') as stream:
        return hashlib.file_digest(stream, 'sha256').hexdigest()

def asset(archive, name, cap):
    found = [item for item in archive.infolist() if item.filename == name]
    if len(found) != 1 or found[0].is_dir() or not (0 < found[0].file_size <= cap):
        raise ValueError('Missing, duplicate, or oversized expected asset: ' + name)
    return archive.read(found[0])

def run(*command):
    subprocess.run(command, check=True, timeout=45)

def prepare(args):
    if not re.fullmatch(r'[a-f0-9]{64}', args.sha256) or any(not re.fullmatch(r'[a-f0-9]{40}', sha) for sha in [args.build, args.head]):
        raise ValueError('Expected a pinned GitHub artifact digest and source/merge SHAs.')
    if not args.archive.is_file() or not (0 < args.archive.stat().st_size <= ZIP_LIMIT):
        raise ValueError('Input archive exceeds the capture budget.')
    if digest(args.archive) != args.sha256:
        raise ValueError('Archive digest differs from the trusted GitHub receipt.')
    if not (0 < args.captured_at <= int(time.time() * 1000) + 60_000):
        raise ValueError('Expected the trusted artifact timestamp in Unix milliseconds.')
    if min(args.run, args.artifact) < 1:
        raise ValueError('GitHub run and artifact IDs are required.')
    if not args.out.parent.is_dir() or args.out.exists():
        raise ValueError('Choose a new output directory under an existing staging path.')
    with tempfile.TemporaryDirectory(dir=args.out.parent, prefix='.review-') as temporary:
        scratch = Path(temporary)
        staged = scratch / 'candidate'
        staged.mkdir()
        with ZipFile(args.archive) as archive:
            receipt = json.loads(asset(archive, 'keyboard/batch17-acceptance.json', JSON_LIMIT))
            if receipt.get('buildRef') != args.build or receipt.get('input') != 'keyboard' or receipt.get('failures') != [] \
                    or receipt.get('normalControlsOnly') is not True or receipt.get('debugTeleportUsed') is not False:
                raise ValueError('Capture receipt is not the pinned successful normal-input run.')
            for index, scene in enumerate(SCENES):
                frame = asset(archive, 'keyboard/' + scene + '.png', IMAGE_LIMIT)
                if len(frame) < 33 or frame[:16] != b'\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR':
                    raise ValueError('Expected PNG frame.')
                w,h = struct.unpack('!II',frame[16:24])
                if not (0 < w <= 1920 and 0 < h <= 1080):
                    raise ValueError('Frame dimensions exceed the capture budget.')
                part = scratch / f'shot-{index}.png'
                part.write_bytes(frame)
                run('ffmpeg','-nostdin','-v','error','-protocol_whitelist','file','-loop','1','-framerate','24',
                    '-i',str(part),'-t','3','-vf','scale=960:540:force_original_aspect_ratio=decrease,pad=960:540:(ow-iw)/2:(oh-ih)/2:0x10131a,setsar=1',
                    '-an','-c:v','libx264','-profile:v','baseline','-level','3.1','-pix_fmt','yuv420p','-preset','fast','-crf','24','-threads','2',str(scratch / f'part-{index}.mp4'))
        # Package one actual game frame for the left panel only. Keep it out of
        # the verified right-hand clip and out of any deployment directory.
        frame = scratch / 'watch-frame.png'
        for width, height in [(720, 404), (480, 270), (320, 180)]:
            run('ffmpeg','-y','-nostdin','-v','error','-protocol_whitelist','file',
                '-i',str(scratch/'shot-4.png'),'-frames:v','1','-vf',
                f'scale={width}:{height}:force_original_aspect_ratio=decrease',
                '-threads','1',str(frame))
            if 0 < frame.stat().st_size <= 512 * 1024:
                break
        else:
            raise ValueError('Frame exceeds the TV Watch budget.')
        frame_hash = digest(frame)
        relative = f'frames/{frame_hash}.png'
        preview = staged/'unpublished-build-pane'
        (preview/'frames').mkdir(parents=True)
        os.rename(frame, preview/relative)
        frame_manifest = {
            'schema': 1, 'sequence': args.artifact, 'sourceSha': args.build,
            'capturedAt': args.captured_at, 'imageSha256': frame_hash, 'file': relative,
        }
        (preview/'build-frame.json').write_text(json.dumps(frame_manifest,indent=2)+'\n',encoding='utf-8')
        concat = scratch/'parts.txt'
        concat.write_text(''.join(f"file 'part-{i}.mp4'\n" for i in range(len(SCENES))),encoding='utf-8')
        clip = staged/'recap.mp4'
        run('ffmpeg','-nostdin','-v','error','-protocol_whitelist','file','-f','concat','-safe','1','-i',str(concat),'-c','copy','-movflags','+faststart',str(clip))
        if not (0 < clip.stat().st_size <= CLIP_LIMIT):
            raise ValueError('Rendered recap exceeds the clip budget.')
        run('ffmpeg','-nostdin','-v','error','-protocol_whitelist','file','-i',str(clip),'-f','null','-')
        candidate = {
            'schema': 'tgg.tv-watch.capture-candidate.v1', 'status': 'needs-review', 'ready': False,
            'kind': 'silent-montage-from-verified-qa-frames', 'sourceHeadSha': args.head, 'testedBuildSha': args.build,
            'runId': args.run, 'artifactId': args.artifact, 'inputArchiveSha256': args.sha256,
            'captureEndedAt': receipt.get('finishedAt'), 'frames': list(SCENES),
            'draftBuildPane': 'unpublished-build-pane/build-frame.json',
            'file': 'recap.mp4', 'mediaSha256': digest(clip), 'bytes': clip.stat().st_size
        }
        (staged/'candidate.json').write_text(json.dumps(candidate,indent=2)+'\n',encoding='utf-8')
        # The ready manifest belongs to the existing independent review gate, not capture.
        os.rename(staged, args.out)
    print('Prepared review-only recap; no ready manifest was emitted.')

if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    for name in ('archive','out'):
        parser.add_argument('--'+name, type=Path, required=True)
    for name in ('sha256','build','head'):
        parser.add_argument('--'+name, required=True)
    for name in ('run','artifact','captured_at'):
        parser.add_argument('--'+name.replace('_','-'), type=int, required=True)
    try:
        prepare(parser.parse_args())
    except (OSError, ValueError, subprocess.SubprocessError) as exc:
        parser.exit(1, f'Capture could not be prepared: {exc}\n')
