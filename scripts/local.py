"""One local job over private stdin/stdout. No HTTP listener."""
import io, os, sys, time, hashlib
from pathlib import Path
import psutil
from PIL import Image, ImageOps, ImageEnhance

home = Path(os.environ["LOCALAPPDATA"]) / "AutoClipp"
os.environ.update(U2NET_HOME=str(home), OMP_NUM_THREADS="2", OPENBLAS_NUM_THREADS="1")
Image.MAX_IMAGE_PIXELS = 4194304


def upscale(im, scale):
    import torch
    import torch.nn.functional as F
    import numpy as np
    torch.set_num_threads(2)
    path = home / "x4.pth"
    if hashlib.sha256(path.read_bytes()).hexdigest() != "4fa0d38905f75ac06eb49a7951b426670021be3018265fd191d2125df9d682f1":
        raise ValueError("Invalid weights")
    weights = torch.load(path, map_location="cpu", weights_only=True)["params_ema"]

    def conv(x, key):
        return F.conv2d(x, weights[key+".weight"], weights[key+".bias"], padding=1)

    def infer(tile):
        x = torch.from_numpy(np.array(tile)).permute(2,0,1)[None].float()/255
        first = x = conv(x, "conv_first")
        for i in range(23):
            residual = x
            for j in range(1,4):
                stack = [x]
                for k in range(1,6):
                    y = conv(torch.cat(stack,1), f"body.{i}.rdb{j}.conv{k}")
                    if k < 5:
                        stack.append(F.leaky_relu(y,0.2))
                x = x + y*0.2
            x = residual + x*0.2
        x = first + conv(x, "conv_body")
        for layer in ["conv_up1","conv_up2","conv_hr"]:
            if layer != "conv_hr":
                x = F.interpolate(x, scale_factor=2)
            x = F.leaky_relu(conv(x, layer),0.2)
        return Image.fromarray((conv(x,"conv_last")[0].permute(1,2,0).clamp(0,1)*255).round().byte().numpy())

    w,h = im.size
    if max(w,h)>768:
        raise ValueError("Upscaling limited to 768 px")
    out = Image.new("RGB",(4*w,4*h))
    with torch.inference_mode():
        for y in range(0,h,192):
            for x in range(0,w,192):
                a,b = max(0,x-24),max(0,y-24)
                tile = infer(im.crop((a,b,min(w,x+216),min(h,y+216))))
                l,t = (x-a)*4,(y-b)*4
                out.paste(tile.crop((l,t,l+768,t+768)),(x*4,y*4))
    return out if scale == 4 else out.resize((2*w,2*h),Image.Resampling.LANCZOS)


def process(im, op):
    if op in ("Transparent","White","Lilac","Black"):
        if not (home/"models"/"u2netp"/"u2netp.onnx").is_file():
            raise ValueError("Missing mask weights")
        import rembg
        cut = rembg.remove(im,session=rembg.new_session("u2netp",providers=["CPUExecutionProvider"])).convert("RGBA")
        lo,hi = cut.getchannel("A").getextrema()
        if hi-lo < 100:
            raise ValueError("Insufficient mask contrast")
        if op=="Transparent":
            return cut
        bg = Image.new("RGB",im.size,"#e7dcff" if op=="Lilac" else op)
        bg.paste(cut,mask=cut.getchannel("A"))
        return bg
    if op in ("2x","4x"):
        return upscale(im,int(op[0]))
    if op=="Enhance":
        return ImageEnhance.Sharpness(ImageOps.autocontrast(im,cutoff=1)).enhance(1.35)
    if op.startswith("Resize "):
        size=int(op.split()[1])
        return ImageOps.contain(im,(size,size),Image.Resampling.LANCZOS)
    if op=="Square crop":
        return ImageOps.fit(im,(min(im.size),)*2)
    if op in ("Compress","JPEG","WebP","PNG"):
        return im
    raise ValueError("Unknown operation")


if __name__=="__main__":
    start=time.monotonic()
    proc=psutil.Process()
    if psutil.virtual_memory().available < 2*1024**3:
        raise MemoryError()
    op=sys.argv[1]
    im=Image.open(io.BytesIO(sys.stdin.buffer.read(25_000_000)))
    if max(im.size)>2048:
        raise ValueError("Too large")
    out=process(im.convert("RGB"),op)
    fmt={"Compress":"JPEG","JPEG":"JPEG","WebP":"WEBP"}.get(op,"PNG")
    buf=io.BytesIO()
    out.save(buf,fmt,quality=70 if op=="Compress" else 92,optimize=True)
    sys.stdout.buffer.write(buf.getvalue())
    elapsed=time.monotonic()-start
    cpu=proc.cpu_times()
    print(op,out.size,fmt,len(buf.getvalue()),round(elapsed,2),round(100*(cpu.user+cpu.system)/elapsed/psutil.cpu_count(),1),round(proc.memory_info().peak_wset/1048576),file=sys.stderr)
