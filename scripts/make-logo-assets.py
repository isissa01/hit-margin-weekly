# Cut site assets from the ChatGPT logo (assets/logo-chatgpt.png, 1254x1254, black on #FFD400).
# Usage: Work/asr-env/Scripts/python.exe -I scripts/make-logo-assets.py <project_dir>
import sys
from pathlib import Path
from PIL import Image

root = Path(sys.argv[1])
src = Image.open(root / 'assets' / 'logo-chatgpt.png').convert('RGB')
out = root / 'assets' / 'site'
out.mkdir(parents=True, exist_ok=True)
YELLOW = (255, 212, 0)

def clean(img):
    # Flatten the slightly noisy generated background to one exact yellow; keep ink pixels.
    px = img.load()
    for y in range(img.height):
        for x in range(img.width):
            r, g, b = px[x, y]
            px[x, y] = (17, 17, 17) if (r + g + b) < 330 else YELLOW
    return img

# Square mark (H+M) -> app icon.
mark = clean(src.crop((52, 461, 383, 792)).resize((512, 512), Image.LANCZOS))
mark.save(out / 'logo-512.png', optimize=True)

# Full lockup (mark + wordmark) on yellow.
lock = clean(src.crop((60, 470, 1195, 790)))
lock.save(out / 'logo-wordmark.png', optimize=True)

# Social share card 1200x630.
og = Image.new('RGB', (1200, 630), YELLOW)
w = 1000
l2 = lock.resize((w, int(lock.height * w / lock.width)), Image.LANCZOS)
og.paste(l2, ((1200 - w) // 2, (630 - l2.height) // 2))
og.save(out / 'og.png', optimize=True)
print('wrote', [p.name for p in out.iterdir()])
