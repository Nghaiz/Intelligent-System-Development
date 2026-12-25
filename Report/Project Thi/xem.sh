#!/bin/bash
# xem.sh N [dpi] [cột]: dựng chương N rồi ghép ảnh các trang để soát
cd "$(dirname "$0")"; N=$1; D=${2:-50}; C=${3:-5}; PY=../../.venv/Scripts/python.exe
PYTHONIOENCODING=utf8 $PY build.py --chapter $N 2>/dev/null | tail -12
rm -f /d/DevCache/tmp/x${N}-*.png; pdftoppm -r $D -png kiemtra_ch$N.pdf /d/DevCache/tmp/x$N
$PY -c "
from PIL import Image;import glob,sys
fs=sorted(glob.glob('D:/DevCache/tmp/x$N-*.png'));im=[Image.open(f) for f in fs];w,h=im[0].size;c=$C
for k in range(0,len(im),c*2):
    b=im[k:k+c*2];o=Image.new('RGB',(w*c,h*((len(b)+c-1)//c)),'white');[o.paste(x,(i%c*w,i//c*h)) for i,x in enumerate(b)];o.save(f'D:/DevCache/tmp/xem${N}_{k//(c*2)}.png')
print(len(im),'trang')"
