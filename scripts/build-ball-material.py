"""Bake original composite leather, debossed channels and foil into the match ball."""
import math
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

width, height = 768, 384
colour, relief = Image.new('RGB', (width, height)), Image.new('L', (width, height))
albedo, bump = colour.load(), relief.load()
for j in range(height):
    theta = math.pi*(j+0.5)/height
    y, ring = math.cos(theta), math.sin(theta)
    cells = max(6, round(148*ring))
    for i in range(width):
        u, v = (i+.5)/width, (j+.5)/height
        angle = 2*math.pi*u
        x, z = -math.cos(angle)*ring, math.sin(angle)*ring
        # Two great-circle channels and two curved channels bound the eight panels.
        distances = [abs(y), abs(z), abs(x - .54 - .23*z*z), abs(x + .54 + .23*z*z)]
        channel = min(distances)
        row = int(v*75)
        dx = ((u*cells + .5*(row%2) + .10*math.sin(row*3.3)) % 1) - .5
        dy = ((v*75 + .06*math.sin(5*angle)) % 1) - .5
        pebble = max(0, 1 - (dx*dx*3.6+dy*dy*3.9))**.7
        shade = .96 + .10*pebble + .025*math.sin(i*7+j*2.1)
        amber = (197, 82, 42) if (z*y > 0) else (208, 94, 47)
        blend = min(1,max(0,(channel-.014)/.018))
        edge = math.exp(-((channel-.038)/.009)**2)
        albedo[i,j] = tuple(round((1-blend)*b + blend*(a*shade+edge*9)) for a,b in zip(amber,(39,32,29)))
        bump[i,j] = int(45+(90+88*pebble)*blend)
d = ImageDraw.Draw(colour)
font = ImageFont.truetype('public/assets/fonts/BarlowCondensed-ExtraBoldItalic.ttf',22)
d.text((100,136),'COURTIQ',fill=(255,209,136),font=font,anchor='mm',stroke_width=1,stroke_fill=(103,53,32))
out=Path('public/assets/equipment')
colour.save(out/'streetball.webp',quality=91,method=6)
relief.save(out/'streetball-height.webp',quality=87,method=6)
