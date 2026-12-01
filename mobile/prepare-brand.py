"""Gera recursos nativos a partir do símbolo oficial, sem alterar os arquivos de marca."""
from pathlib import Path
from PIL import Image, ImageOps
import json
import sys

root = Path(__file__).resolve().parent
source = root.parent / "brand/identidade-visual/logo/1_20261111_222414_0000.webp"
mark = Image.open(source).convert("RGBA")
# Preserva proporções e a marca existente; fundo preto compatível com a identidade.
background = (21, 21, 21, 255)
def artwork(size, ratio=0.82, transparent=False):
    width, height = size
    canvas = Image.new("RGBA", size, (0, 0, 0, 0) if transparent else background)
    side = max(1, round(min(size) * ratio))
    image = ImageOps.contain(mark, (side, side), Image.Resampling.LANCZOS)
    canvas.alpha_composite(image, ((width-image.width)//2, (height-image.height)//2))
    return canvas if transparent else canvas.convert("RGB")

def android():
    res = root / "android/app/src/main/res"
    counts = {"launcher": 0, "foreground": 0, "splash": 0}
    # Densidades nativas já criadas pelo Capacitor.
    for p in res.glob("mipmap-*/ic_launcher*.png"):
        size = Image.open(p).size
        foreground = p.stem == "ic_launcher_foreground"
        if foreground:
            artwork(size, 0.58, True).save(p)
            counts["foreground"] += 1
        elif p.stem in ("ic_launcher", "ic_launcher_round"):
            artwork(size, 0.90).save(p)
            counts["launcher"] += 1
    for p in res.glob("drawable*/splash.png"):
        artwork(Image.open(p).size, 0.33).save(p)
        counts["splash"] += 1
    # A cor do plano de fundo adaptativo deve combinar com o símbolo.
    values = res / "values/ic_launcher_background.xml"
    if values.exists():
        import xml.etree.ElementTree as ET
        doc = ET.parse(values)
        for element in doc.getroot().findall("color"):
            if element.attrib.get("name") == "ic_launcher_background":
                element.text = "#151515"
        doc.write(values, encoding="utf-8", xml_declaration=True)
    if counts["launcher"] < 5 or counts["foreground"] < 5:
        raise RuntimeError("Recursos Android do launcher ausentes: " + str(counts))
    print("Marca Android aplicada:", counts)

def ios():
    assets = root / "ios/App/App/Assets.xcassets"
    icons = assets / "AppIcon.appiconset"
    config = json.loads((icons / "Contents.json").read_text())
    count = 0
    for entry in config.get("images", []):
        filename = entry.get("filename")
        if not filename:
            continue
        p = icons / filename
        if p.exists():
            size = Image.open(p).size
        else:
            scale = int(entry.get("scale", "1x").rstrip("x"))
            size = tuple(round(float(n) * scale) for n in entry.get("size", "1024x1024").split("x"))
        artwork(size, 0.90).save(p)
        count += 1
    if not count:
        raise RuntimeError("AppIcon do iOS ausente")
    splash = assets / "Splash.imageset"
    for p in splash.glob("*.png"):
        artwork(Image.open(p).size, 0.33).save(p)
    print("Marca iOS aplicada:", count, "ícones")

if __name__ == "__main__":
    if len(sys.argv) != 2 or sys.argv[1] not in ("android", "ios"):
        raise SystemExit("Uso: python mobile/prepare-brand.py android|ios")
    {"android": android, "ios": ios}[sys.argv[1]]()
