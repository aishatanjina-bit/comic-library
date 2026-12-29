"""Pictures of every page of a comic's own PDF, for the reader. The PDF itself is kept, untouched.
   python3 tools/pages_from_pdf.py public/comics/potion-of-flight
   Needs: pip install pymupdf pillow. Whole pages, in order, nothing cropped or recoloured.
   m: for ordinary screens and phones, l: for sharp screens and zooming in, cover.webp: the shelf."""
import io, os, sys
import pymupdf
from PIL import Image
d = sys.argv[1]; doc = pymupdf.open(d + '/original.pdf')
def picture(p, w):
    k = w / p.rect.width; m = p.get_pixmap(matrix=pymupdf.Matrix(k, k), colorspace=pymupdf.csRGB, alpha=False); return Image.frombytes('RGB', (m.width, m.height), m.samples)
for s in 'ml': os.makedirs(f'{d}/{s}', exist_ok=True)
for i, p in enumerate(doc, 1):
    big = picture(p, 1863); big.save(f'{d}/l/{i:03}.webp', quality=90, method=6)
    big.resize((1080, round(1080 * big.height / big.width)), Image.LANCZOS).save(f'{d}/m/{i:03}.webp', quality=87, method=6)
    if i == 1: big.resize((480, round(480 * big.height / big.width)), Image.LANCZOS).save(d + '/cover.webp', quality=86, method=6)
print(len(doc), 'pages')
