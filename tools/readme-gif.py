"""Joins the frames of `npm run readme-images` into docs/images/tung-ngay.gif. Needs Pillow."""
from collections import Counter
from pathlib import Path

from PIL import Image

root = Path(__file__).parent.parent
frames = [Image.open(path).convert("RGB") for path in sorted((root / "test-results/readme-frames").glob("*.png"))]
# One set of colours for the whole film, so that nothing flickers: the most used ones of all frames.
# Taken as they are, not averaged, so that white stays white.
used = Counter()
for frame in frames:
    for count, colour in frame.getcolors(1 << 24):
        used[colour] += count
palette = Image.new("P", (1, 1))
chosen = []
for colour, _ in used.most_common():
    # Near twins of a chosen colour are left out: Pillow would mix them up.
    if all(max(abs(a - b) for a, b in zip(colour, other)) > 8 for other in chosen):
        chosen.append(colour)
    if len(chosen) == 256:
        break
palette.putpalette([part for colour in chosen for part in colour])
small = [frame.quantize(palette=palette, dither=Image.Dither.NONE) for frame in frames]
times = [900] + [110] * (len(small) - 2) + [3000]
target = root / "docs/images/tung-ngay.gif"
small[0].save(target, save_all=True, append_images=small[1:], duration=times, loop=0, optimize=True)
print(f"{len(small)} frames, {frames[0].size}, {target.stat().st_size / 1e6:.2f} MB")
