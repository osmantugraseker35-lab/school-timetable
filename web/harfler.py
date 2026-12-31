# /// script
# requires-python = ">=3.12"
# dependencies = ["fonttools[woff]"]
# ///
"""PNG çıktısında kullanılan harflerin çizgilerini yazı tipinden src/harfler.json dosyasına çıkarır: uv run harfler.py"""

import json
from pathlib import Path

from fontTools.pens.cu2quPen import Cu2QuPen
from fontTools.pens.recordingPen import DecomposingRecordingPen
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

HERE = Path(__file__).parent
FILES = HERE / "node_modules/@fontsource-variable/sofia-sans/files"
# Türkçe ve batı dillerindeki adlar.
CHARS = [chr(c) for c in [*range(0x20, 0x7F), *range(0xC0, 0x100), *map(ord, "ĞğİıŞş"), 0x2013, 0x2019, 0x2026]]


def outline(glyphs, name):
    pen = DecomposingRecordingPen(glyphs)
    glyphs[name].draw(Cu2QuPen(pen, 1))
    path = []
    for op, points in pen.value:
        if op == "qCurveTo":
            # Art arda gelen denetim noktalarının ortası eğrinin üstündedir.
            for i, control in enumerate(points[:-1]):
                end = points[-1] if i == len(points) - 2 else tuple((a + b) / 2 for a, b in zip(control, points[i + 1]))
                path += [2, *map(round, control), *map(round, end)]
        elif op in ("moveTo", "lineTo"):
            path += [0 if op == "moveTo" else 1, *map(round, points[0])]
    return path


def weight(value):
    found = {}
    for part in ("latin", "latin-ext"):
        font = instantiateVariableFont(TTFont(FILES / f"sofia-sans-{part}-wght-normal.woff2"), {"wght": value})
        glyphs, names = font.getGlyphSet(), font.getBestCmap()
        scale = 1000 / font["head"].unitsPerEm
        assert scale == 1, scale
        for char in CHARS:
            if char not in found and ord(char) in names:
                name = names[ord(char)]
                found[char] = [glyphs[name].width, *outline(glyphs, name)]
    return found


result = {"normal": weight(400), "kalin": weight(650)}
(HERE / "src/harfler.json").write_text(json.dumps(result, ensure_ascii=False, separators=(",", ":")), encoding="utf8")
