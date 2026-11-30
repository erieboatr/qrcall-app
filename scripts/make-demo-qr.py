#!/usr/bin/env python3
"""Regenerate the demo QR code images in public/demo/.

Run from the repo root:  pip install segno && python3 scripts/make-demo-qr.py

Each image is black on white with a 4-module quiet zone, and opens the
live call form for one demo machine on https://www.qrcall.app.
Never hand-edit the SVG files; one missing path segment breaks the code.
"""
import re
from urllib.parse import quote

import segno

SITE_URL = "https://www.qrcall.app"
MACHINES = [
    ("conveyor-1", "Conveyor 1", "Line 1"),
    ("filler", "Filler", "Filling Room"),
    ("case-packer", "Case Packer", "Packing"),
]

for slug, name, loc in MACHINES:
    url = f"{SITE_URL}/call?plant=QRcall&equip={quote(name)}&loc={quote(loc)}"
    qr = segno.make(url, error="m", micro=False)
    qr.save(
        f"public/demo/{slug}.svg",
        kind="svg",
        scale=8,
        border=4,
        dark="#000000",
        light="#ffffff",
        xmldecl=False,
        svgns=True,
        title=f"QR code for {name}",
        nl=True,
    )
    path = f"public/demo/{slug}.svg"
    with open(path, encoding="utf-8") as fh:
        svg = fh.read()
    # Add a viewBox so the image scales cleanly when CSS resizes it.
    size = re.search(r'width="(\d+)"', svg).group(1)
    svg = svg.replace("<svg ", f'<svg viewBox="0 0 {size} {size}" ', 1)
    with open(path, "w", encoding="utf-8") as fh:
        fh.write(svg)
    print(slug, url)
