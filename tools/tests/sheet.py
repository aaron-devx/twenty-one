import sys
from PIL import Image
# sheet.py out cols width files...
out, cols, w = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]); names = sys.argv[4:]
ims = [Image.open(n).convert('RGB') for n in names]; h = int(w * ims[0].height / ims[0].width); rows = (len(ims) + cols - 1) // cols
s = Image.new('RGB', (cols * w, rows * h))
for i, im in enumerate(ims): s.paste(im.resize((w, h), Image.LANCZOS), ((i % cols) * w, (i // cols) * h))
s.save(out, quality=88)
