"""Convert the CC0 Godot/UE source maps into the skin-tintable CourtIQ WebPs.

Run from the project root with Python and Pillow. Supply the extracted pack's
"Base Characters/Godot - UE" directory as the only argument.
"""
from pathlib import Path
import sys
from PIL import Image

source = Path(sys.argv[1])
output = Path('public/assets/player')
surfaces = [
    ('river', 'T_Superhero_Male_Dark', 'T_Superhero_Male_Normal'),
    ('sky', 'T_Superhero_Female_Dark_BaseColor', 'T_Superhero_Female_Normal'),
]


def read_atlas(name):
    with Image.open(source / (name + '.png')) as image:
        return image.convert('RGB').resize((1024, 1024), Image.Resampling.LANCZOS)


def reference_tone(channel):
    histogram = channel.histogram()
    target = sum(histogram) * 0.55
    cumulative = 0
    for value, count in enumerate(histogram):
        cumulative += count
        if cumulative >= target:
            return max(1, value)
    raise ValueError('Empty channel')


for athlete, colour_name, normal_name in surfaces:
    complexion = read_atlas(colour_name)
    lookup = []
    for channel in complexion.split():
        tone = reference_tone(channel)
        lookup.extend(min(255, round(218 * (value / tone) ** 1.08)) for value in range(256))
    complexion.point(lookup).save(output / (athlete + '-skin.webp'), quality=91, method=6)
    read_atlas(normal_name).save(output / (athlete + '-relief.webp'), quality=91, method=6)

with Image.open(source / 'T_Eye_Brown.png') as eye:
    eye.convert('RGB').save(output / 'iris.webp', quality=91, method=6)
