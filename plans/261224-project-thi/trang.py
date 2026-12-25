import fitz,sys
d=fitz.open("projectThi_CT_07_nghiand.pdf"); print(len(d))
from PIL import Image
import io,os
os.makedirs("D:/DevCache/tmp/trang",exist_ok=True)
ims=[]
for i,p in enumerate(d):
    x=p.get_pixmap(dpi=110); ims.append(Image.frombytes("RGB",(x.width,x.height),x.samples))
n=4
for k in range(0,len(ims),n):
    g=ims[k:k+n]; w,h=g[0].size
    s=Image.new("RGB",(w*len(g)+10*(len(g)-1),h),"gray")
    for j,m in enumerate(g): s.paste(m,(j*(w+10),0))
    s.save(f"D:/DevCache/tmp/trang/t{k//n:02d}.png")
