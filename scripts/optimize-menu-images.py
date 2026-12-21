"""Create web-sized copies of the source photographs without cropping, and small square thumbnails."""
from pathlib import Path
from PIL import Image, ImageOps

live = Path('public/images/menu/live')
for source in live.glob('*.png'):
    with Image.open(source) as image:
        image.thumbnail((800, 800), Image.Resampling.LANCZOS)
        image.save(source.with_suffix('.webp'), 'WEBP', quality=85, method=6)

# 400x400 thumbnails for the marquee, menu grid and admin list.
thumbs = Path('public/images/menu/thumbs')
thumbs.mkdir(parents=True, exist_ok=True)
for source in sorted(live.glob('*.webp')):
    with Image.open(source) as image:
        thumb = ImageOps.fit(image.convert('RGB'), (400, 400), Image.Resampling.LANCZOS)
        thumb.save(thumbs / source.name, 'WEBP', quality=80, method=6)
