# Crop the .paper area (1123x1588 at 0,0) out of a full-page screenshot.
# usage: python crop-paper.py <full.png> <out.png>
import sys
from PIL import Image
im = Image.open(sys.argv[1])
print('full', im.size)
im.crop((0, 0, 1123, 1588)).save(sys.argv[2])
print('saved', sys.argv[2])
