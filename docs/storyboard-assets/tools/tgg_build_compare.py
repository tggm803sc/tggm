#!/usr/bin/env python3
"""Compose a verified matched-camera contact sheet without changing source pixels."""
import argparse
import hashlib
import io
import json
import re
from pathlib import Path
from zipfile import ZipFile

from PIL import Image, ImageDraw, ImageFont

SHA = re.compile(r"[a-f0-9]{40}\Z")
SHOT = re.compile(r"[a-z0-9][a-z0-9-]{0,23}\Z")
ZIP_CAP = 16 * 1024 * 1024
FILE_CAP = 5 * 1024 * 1024

def exact_member(z, name):
    pick = [x for x in z.infolist() if x.filename == name]
    if len(pick) != 1 or pick[0].is_dir() or not 0 < pick[0].file_size <= FILE_CAP:
        raise ValueError("Missing, ambiguous or oversized evidence member: " + name)
    return z.read(pick[0])

def compose(archive, expected_sha, output, title="TGG Build Compare", crop=None):
    if not re.fullmatch(r"[a-f0-9]{64}", expected_sha):
        raise ValueError("Use the trusted, full artifact SHA-256.")
    if not 0 < archive.stat().st_size <= ZIP_CAP:
        raise ValueError("Archive outside the comparison size budget.")
    raw = archive.read_bytes()
    if hashlib.sha256(raw).hexdigest() != expected_sha:
        raise ValueError("Artifact checksum mismatch.")
    with ZipFile(io.BytesIO(raw)) as z:
        stamps = exact_member(z, "revisions.txt").decode().splitlines()
        revision = dict(row.split("=",1) for row in stamps)
        if len(stamps) != 3 or set(revision) != {"base","pr","tested"} or not all(SHA.fullmatch(x) for x in revision.values()):
            raise ValueError("Missing full source revisions.")
        before = json.loads(exact_member(z, "before.json"))
        after = json.loads(exact_member(z, "after.json"))
        if before != after:
            raise ValueError("Camera, viewport or device receipts differ.")
        wanted=(before["viewport"]["width"],before["viewport"]["height"])
        if not all(type(d) is int and 200 <= d <= 1920 for d in wanted):
            raise ValueError("Unexpected viewport.")
        shots=[row["name"] for row in before["receipt"]]
        if not 1 <= len(shots) <= 4 or len(set(shots)) != len(shots) or not all(SHOT.fullmatch(k) for k in shots):
            raise ValueError("Unexpected shot list.")
        box=crop if crop else (0,0,*wanted)
        x1,y1,x2,y2=box
        if not(0<=x1<x2<=wanted[0] and 0<=y1<y2<=wanted[1]):
            raise ValueError("Crop outside matched viewport.")
        pairs=[]
        for shot in shots:
            pair=[]
            for side in ("before","after"):
                img=Image.open(io.BytesIO(exact_member(z, side+"-"+shot+".png")))
                if img.format!="PNG" or img.size!=wanted:
                    raise ValueError("Image does not match the receipt viewport.")
                pair.append(img.convert("RGB").crop(box))
            pairs.append(pair)
    pad=18
    width,height=pairs[0][0].size
    header=96
    label=36
    sheet=Image.new("RGB",(width*2+pad*3,header+len(pairs)*(height+label+pad)+36),"#141820")
    painter=ImageDraw.Draw(sheet)
    def font(size):
        try:return ImageFont.truetype("DejaVuSans.ttf",size)
        except OSError:return ImageFont.load_default(size=size)
    painter.text((pad,12), title, font=font(28),fill="#f3f5f8")
    painter.text((pad,53),"Matched game camera  |  Before "+revision["base"][:7]+"  /  After "+revision["tested"][:7],font=font(16),fill="#b3c8db")
    for i,(shot,pair) in enumerate(zip(shots,pairs)):
        y=header+i*(height+label+pad)
        for j,frame in enumerate(pair):
            x=pad+j*(width+pad)
            painter.text((x,y+3),("BEFORE" if j==0 else "AFTER")+"   "+shot.upper(),font=font(17),fill="#f3f5f8")
            sheet.paste(frame,(x,y+label))
    painter.text((pad,sheet.height-28),"Hosted browser, staged camera. Visual review only; not physical-device performance.",font=font(14),fill="#b3c8db")
    if output.exists(): raise ValueError("Choose a new output file; existing evidence is not overwritten.")
    sheet.save(output)
    return {"base":revision["base"],"tested":revision["tested"],"pairs":len(pairs),"viewport":wanted,"crop":box}

if __name__ == "__main__":
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument("archive",type=Path)
    ap.add_argument("sha256")
    ap.add_argument("output",type=Path)
    ap.add_argument("--title",default="TGG Build Compare")
    ap.add_argument("--crop",nargs=4,type=int,metavar=("L","T","R","B"))
    args=ap.parse_args()
    print(json.dumps(compose(args.archive,args.sha256,args.output,args.title,args.crop)))
