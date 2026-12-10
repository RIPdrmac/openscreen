"""Rasterise the Research in Public "R" mark (build/icon.svg) into every app and tray icon.

Usage: python3 scripts/generate-rip-icons.py .   (needs Pillow; run from the repo root)
"""
import os, sys
from PIL import Image, ImageDraw

ROOT = sys.argv[1]
BG = (0x15, 0x17, 0x1B, 255)
WHITE, ORANGE, BLUE = (255, 255, 255, 255), (0xFF, 0x5A, 0x1F, 255), (0x4F, 0x7D, 0xFF, 255)
SS = 8  # supersampling factor

def draw_mark(d, ox, oy, k, colors):
	w, o, b = colors
	d.rectangle([ox, oy, ox + 16 * k, oy + 70 * k], fill=w)
	# Right half of the circle centred (22,16), r 16: M22 0 A16 16 0 0 1 22 32 Z
	d.pieslice([ox + 6 * k, oy, ox + 38 * k, oy + 32 * k], -90, 90, fill=o)
	d.polygon([(ox + 22 * k, oy + 38 * k), (ox + 38 * k, oy + 70 * k), (ox + 22 * k, oy + 70 * k)], fill=b)

def app_icon(size):
	S = size * SS
	im = Image.new("RGBA", (S, S), BG)
	f = S / 1024
	draw_mark(ImageDraw.Draw(im), 345.2342857142857 * f, 204.8 * f, 8.777142857142858 * f, (WHITE, ORANGE, BLUE))
	return im.resize((size, size), Image.LANCZOS)

def tray_template(size):
	# Mark only, black on transparent, filling the height: macOS tints it for the menu bar.
	S = size * SS
	im = Image.new("RGBA", (S, S), (0, 0, 0, 0))
	k = S / 70
	black = (0, 0, 0, 255)
	draw_mark(ImageDraw.Draw(im), (S - 38 * k) / 2, 0, k, (black, black, black))
	return im.resize((size, size), Image.LANCZOS)

png_dir = os.path.join(ROOT, "icons/icons/png")
master = app_icon(1024)
for s in (16, 24, 32, 48, 64, 128, 256, 512, 1024):
	(master if s == 1024 else app_icon(s)).save(os.path.join(png_dir, f"{s}x{s}.png"), optimize=True)

ico_sizes = (16, 24, 32, 48, 64, 128, 256)
app_icon(256).save(os.path.join(ROOT, "icons/icons/win/icon.ico"), sizes=[(s, s) for s in ico_sizes],
	append_images=[app_icon(s) for s in ico_sizes])
master.save(os.path.join(ROOT, "icons/icons/mac/icon.icns"),
	append_images=[app_icon(s) for s in (16, 32, 64, 128, 256, 512)])

app_icon(512).save(os.path.join(ROOT, "public/openscreen.png"), optimize=True)
tray_template(16).save(os.path.join(ROOT, "public/trayTemplate.png"))
tray_template(32).save(os.path.join(ROOT, "public/trayTemplate@2x.png"))
