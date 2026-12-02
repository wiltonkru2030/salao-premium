"""Gera recursos nativos a partir do símbolo oficial, sem alterar os arquivos de marca."""
from pathlib import Path
from PIL import Image, ImageOps
import json
import sys
import re
import shutil
import plistlib
import xml.etree.ElementTree as ET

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
    # Nomes próprios: nenhuma variante adaptativa ou vetor antigo pode substituir a marca.
    for density, side in {"mdpi":48,"hdpi":72,"xhdpi":96,"xxhdpi":144,"xxxhdpi":192}.items():
        folder = res / ("mipmap-" + density)
        folder.mkdir(parents=True, exist_ok=True)
        artwork((side, side), 0.90).save(folder / "sp_launcher.png")
    draw = res / "drawable-nodpi"
    draw.mkdir(exist_ok=True)
    artwork((432,432),0.62,True).save(draw / "sp_launcher_foreground.png")
    adaptive = res / "mipmap-anydpi-v26"
    adaptive.mkdir(exist_ok=True)
    (adaptive / "sp_launcher.xml").write_text('<?xml version="1.0" encoding="utf-8"?><adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android"><background android:drawable="@color/sp_launcher_background"/><foreground android:drawable="@drawable/sp_launcher_foreground"/></adaptive-icon>')
    (res / "values/sp_launcher_colors.xml").write_text('<resources><color name="sp_launcher_background">#151515</color></resources>')
    manifest = res.parent / "AndroidManifest.xml"
    xml = manifest.read_text()
    xml = re.sub(r'android:icon="[^"]+"', 'android:icon="@mipmap/sp_launcher"', xml)
    xml = re.sub(r'android:roundIcon="[^"]+"', 'android:roundIcon="@mipmap/sp_launcher"', xml)
    if 'android:icon="@mipmap/sp_launcher"' not in xml:
        raise RuntimeError("Manifesto não aponta para logo oficial")
    manifest.write_text(xml)
    # Retorno OAuth restrito ao esquema, host e caminho da Área da Cliente.
    ns = "{http://schemas.android.com/apk/res/android}"
    doc = ET.parse(manifest)
    for permission in ("ACCESS_COARSE_LOCATION", "ACCESS_FINE_LOCATION"):
        name = "android.permission." + permission
        if not any(element.get(ns + "name") == name for element in doc.getroot().findall("uses-permission")):
            ET.SubElement(doc.getroot(), "uses-permission", {ns + "name": name})
    main = next(a for a in doc.getroot().findall("application/activity") if a.get(ns+"name","").endswith("MainActivity"))
    filt = ET.SubElement(main,"intent-filter")
    ET.SubElement(filt,"action",{ns+"name":"android.intent.action.VIEW"})
    for category in ("DEFAULT","BROWSABLE"):
        ET.SubElement(filt,"category",{ns+"name":"android.intent.category."+category})
    ET.SubElement(filt,"data",{ns+"scheme":"br.com.salaopremium.cliente",ns+"host":"auth",ns+"path":"/callback"})
    ET.register_namespace("android","http://schemas.android.com/apk/res/android")
    doc.write(manifest,encoding="utf-8",xml_declaration=True)
    activity = res.parent / "java/br/com/salaopremium/cliente/MainActivity.java"
    if not activity.exists():
        raise RuntimeError("MainActivity esperada ausente")
    shutil.copyfile(root / "android-native/MainActivity.java", activity)
    gradle = root / "android/app/build.gradle"
    data = gradle.read_text()
    data = re.sub(r'versionCode\s+\d+', 'versionCode 112', data)
    data = re.sub(r'versionName\s+"[^"]+"', 'versionName "1.0.12-qa"', data)
    if 'versionCode 112' not in data or 'versionName "1.0.12-qa"' not in data:
        raise RuntimeError("Versão do APK não identificada")
    gradle.write_text(data)
    print("Launcher próprio sp_launcher e Activity com insets nativos aplicados.")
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
        doc = ET.parse(values)
        for element in doc.getroot().findall("color"):
            if element.attrib.get("name") == "ic_launcher_background":
                element.text = "#151515"
        doc.write(values, encoding="utf-8", xml_declaration=True)
    if counts["launcher"] < 5 or counts["foreground"] < 5:
        raise RuntimeError("Recursos Android do launcher ausentes: " + str(counts))
    print("Marca Android aplicada:", counts)

def ios():
    plist = root / "ios/App/App/Info.plist"
    with plist.open("rb") as f:
        info = plistlib.load(f)
    purpose = "Usamos sua localização quando você solicita salões próximos."
    info.setdefault("NSLocationWhenInUseUsageDescription", purpose)
    info.setdefault("NSLocationAlwaysAndWhenInUseUsageDescription", purpose)
    types = info.setdefault("CFBundleURLTypes", [])
    if not any("br.com.salaopremium.cliente" in v.get("CFBundleURLSchemes", []) for v in types):
        types.append({"CFBundleURLName":"br.com.salaopremium.cliente.auth","CFBundleURLSchemes":["br.com.salaopremium.cliente"]})
    with plist.open("wb") as f:
        plistlib.dump(info, f)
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
