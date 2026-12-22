#!/usr/bin/env python3
"""Shrink the site's three font files for the web, by hand, output committed.

    python3 -m venv /tmp/fonts && /tmp/fonts/bin/pip install fonttools brotli
    /tmp/fonts/bin/python tools/make-fonts.py

The .ttf files are the app's own variable fonts (600 KB together). Every page
wants them in the first second, so it is served .woff2 cut down to the Latin a
page here can print: English, Spanish, the accents in a student's name, and
the punctuation and arrows the copy uses. A letter outside that falls back to
the next face in the stack, the way it would for a missing glyph anyway.
"""
from pathlib import Path
from fontTools import subset

FONTS = Path(__file__).resolve().parent.parent / "assets" / "site" / "fonts"
UNICODES = "U+0020-007E,U+00A0-017F,U+0218-021B,U+02C6,U+02DA,U+02DC,U+2010-2015,U+2018-201E,U+2020-2022,U+2026,U+2030,U+2032,U+2033,U+2039,U+203A,U+20AC,U+2122,U+2190-2193,U+2212,U+2713"
for src, out in (
    ("lora/Lora-VariableFont_wght.ttf", "lora.woff2"),
    ("lora/Lora-Italic-VariableFont_wght.ttf", "lora-italic.woff2"),
    ("manrope/Manrope-VariableFont_wght.ttf", "manrope.woff2"),
):
    subset.main([str(FONTS / src), f"--output-file={FONTS / out}", "--flavor=woff2",
                 f"--unicodes={UNICODES}", "--layout-features=kern,liga,calt,ccmp,locl,mark,mkmk,tnum,lnum"])
    print(f"{out:20} {(FONTS / out).stat().st_size / 1024:.1f} KB  (was {(FONTS / src).stat().st_size / 1024:.0f} KB)")
