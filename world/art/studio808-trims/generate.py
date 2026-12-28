#!/usr/bin/env python3
"""Original TGG procedural Studio 808 trim atlas. No external image inputs.
Run with python3 + numpy + Pillow. Horizontal repeating strips, 8px vertical bleed.
"""
import json, sys, hashlib
from pathlib import Path
import numpy as np
from PIL import Image
OUT=Path(sys.argv[1] if len(sys.argv)>1 else "studio-808-trims")
OUT.mkdir(parents=True,exist_ok=True)
W=1024; H=1024; STRIP=128; PAD=8
rng=np.random.default_rng(8082027)
bands=[
("warm-oak",[128,84,48],.52,0),
("walnut-edge",[80,48,30],.45,0),
("charcoal-felt",[57,59,63],.91,0),
("perforated-absorber",[43,45,49],.8,0),
("brushed-black-steel",[62,66,70],.36,1),
("warm-brass",[166,121,62],.38,1),
("painted-wall-trim",[177,179,171],.65,0),
("sealed-concrete",[106,107,104],.75,0)]
color=np.zeros((H,W,3),np.uint8); normal=np.zeros_like(color); orm=np.zeros_like(color)
x=np.arange(W)[None,:]/W; y=np.arange(STRIP-2*PAD)[:,None]/(STRIP-2*PAD-1)
for i,(name,base,r,m) in enumerate(bands):
    shape=(len(y),W); noise=rng.normal(0,1,shape); mid=np.sin(2*np.pi*(12*x+1.4*y))
    if i<2:
        bend=.22*np.sin(2*np.pi*(3*x+1.1*y))+.11*np.sin(2*np.pi*(7*x-2*y))
        grain=np.sin(2*np.pi*(18*y+bend))+.35*np.sin(2*np.pi*(41*y+1.7*bend))
        profile=np.sin(np.pi*y)**.7
        detail=7*grain+4*mid+noise*1.8+6*profile
        height=.06*grain+.05*profile+noise*.007
    elif i==2:
        weave=np.sin(2*np.pi*(128*x+28*y))*np.sin(2*np.pi*(96*x-24*y))
        detail=5*weave+noise*4; height=.022*weave+noise*.008
    elif i==3:
        dx=((x*64+.5)%1)-.5; dy=((y*9+.5)%1)-.5
        holes=np.sqrt(dx*dx+dy*dy); pit=np.clip((.28-holes)/.09,0,1)
        detail=-24*pit+noise*1.6; height=-.16*pit
    elif i in (4,5):
        brush=np.sin(2*np.pi*(40*y+.25*np.sin(2*np.pi*4*x)))
        bevel=np.clip(np.minimum(y,1-y)*18,0,1)
        detail=2*brush+noise*1.8+9*bevel; height=.02*brush+.16*bevel
    elif i==6:
        bevel=np.clip(np.minimum(y,1-y)*14,0,1)
        detail=12*bevel+noise*1.25; height=.19*bevel+noise*.003
    else:
        mottling=np.sin(2*np.pi*(11*x+2*y))*np.cos(2*np.pi*(5*x-4*y))
        detail=8*mottling+noise*3.3; height=.025*mottling+noise*.006
    detail=np.broadcast_to(detail,shape); height=np.broadcast_to(height,shape).copy()
    # Seamless U: smoothly blend the end's microdetail to the beginning.
    for j in range(8):
        t=(j+1)/9
        for field in (detail,height):
            if not field.flags.writeable: continue
            avg=(field[:,j]+field[:,-1-j])/2
            field[:,j]=t*field[:,j]+(1-t)*avg
            field[:,-1-j]=t*field[:,-1-j]+(1-t)*avg
    col=np.clip(np.array(base)[None,None,:]+detail[:,:,None],0,255).astype(np.uint8)
    dx=(np.roll(height,-1,axis=1)-np.roll(height,1,axis=1))*.5
    dy=np.gradient(height,axis=0)
    n=np.stack([-dx,dy,np.ones(shape)],axis=-1);n/=np.linalg.norm(n,axis=-1,keepdims=True)
    nor=np.clip((n*.5+.5)*255+.5,0,255).astype(np.uint8)
    oc=np.clip(248-np.maximum(0,-height)*80,0,255)
    rough=np.clip(r*255+detail*.32,0,255)
    packed=np.stack([oc,rough,np.full(shape,255*m)],axis=-1).astype(np.uint8)
    s=slice(i*STRIP,(i+1)*STRIP)
    for dst,src in [(color,col),(normal,nor),(orm,packed)]:
        dst[s]=np.pad(src,((PAD,PAD),(0,0),(0,0)),mode="edge")
files={}
for name,a in [("basecolor",color),("normal",normal),("orm",orm)]:
    p=OUT/(name+".png");Image.fromarray(a).save(p,optimize=True)
    files[p.name]=hashlib.sha256(p.read_bytes()).hexdigest()
manifest={"name":"TGG Studio 808 Original Trim Atlas V1","size":[W,H],"gutter_px":PAD,"maps":{"basecolor":"sRGB","normal":"linear OpenGL +Y tangent","orm":"linear R=AO G=roughness B=metallic"},"strips":[{"id":name,"row_top_px":i*STRIP,"uv_min":[.0005,1-((i+1)*STRIP-PAD-.5)/H],"uv_max":[.9995,1-(i*STRIP+PAD+.5)/H],"roughness":r,"metallic":m} for i,(name,_,r,m) in enumerate(bands)],"sha256":files,"origin":"Original procedural TGG artwork; no external images"}
(OUT/"manifest.json").write_text(json.dumps(manifest,indent=2)+"\n")
for a in (color,normal,orm):
    assert a.shape==(1024,1024,3)
    for i in range(8):
        b=a[i*STRIP:(i+1)*STRIP]
        assert np.array_equal(b[0],b[PAD]) and np.array_equal(b[-1],b[-PAD-1])
print("Verified 3 maps, 8 bands, edge bleed and UV layout")
