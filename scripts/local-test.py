import sys, io, subprocess
from PIL import Image, ImageOps, ImageChops
sample=ImageOps.fit(Image.open("public/0.webp").convert("RGB"),(320,256))
source=io.BytesIO()
sample.save(source,"PNG")
print("input",len(source.getvalue()),flush=True)
for op in ["Enhance","Compress","Square crop","Resize 512","Resize 1024","JPEG","PNG","WebP","Transparent","White","Black","Lilac","2x","4x"]:
    result=subprocess.run([sys.executable,"scripts/local.py",op],input=source.getvalue(),stdout=subprocess.PIPE,timeout=300,check=True)
    im=Image.open(io.BytesIO(result.stdout))
    im.load()
    dims={"Square crop":(256,256),"Resize 512":(512,410),"Resize 1024":(1024,819),"2x":(640,512),"4x":(1280,1024)}
    assert im.size==dims.get(op,sample.size),im.size
    assert im.format=={"Compress":"JPEG","JPEG":"JPEG","WebP":"WEBP"}.get(op,"PNG")
    if op=="Transparent":
        mask=im.getchannel("A")
        assert mask.getextrema()==(0,255)
    if op=="White":
        assert im.getpixel(next((x,y) for x in range(320) for y in range(256) if not mask.getpixel((x,y))))==(255,255,255)
    if op=="Compress":
        assert len(result.stdout)<len(source.getvalue())
    if op in ("2x","4x","Enhance"):
        assert ImageChops.difference(im,sample.resize(im.size)).getbbox()
print("PASS")
