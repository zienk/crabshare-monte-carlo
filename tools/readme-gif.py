"""Joins the frames of `npm run readme-images` into docs/images/tung-ngay.gif. Needs Pillow."""
from pathlib import Path

from PIL import Image

root = Path(__file__).parent.parent
frames = [Image.open(path).convert("RGB") for path in sorted((root / "test-results/readme-frames").glob("*.png"))]
# One set of colours for the whole film, taken from the busiest frame, so that nothing flickers.
palette = frames[-1].quantize(128, dither=Image.Dither.NONE)
small = [frame.quantize(palette=palette, dither=Image.Dither.NONE) for frame in frames]
times = [900] + [110] * (len(small) - 2) + [3000]
target = root / "docs/images/tung-ngay.gif"
small[0].save(target, save_all=True, append_images=small[1:], duration=times, loop=0, optimize=True)
print(f"{len(small)} frames, {frames[0].size}, {target.stat().st_size / 1e6:.2f} MB")
