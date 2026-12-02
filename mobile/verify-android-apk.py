"""Confere o APK empacotado, não apenas os recursos de origem."""
from pathlib import Path
from zipfile import ZipFile
import subprocess, os, sys, re
sdk = Path(os.environ["ANDROID_HOME"])
aapt = sdk / "build-tools/36.0.0/aapt"
apk = sys.argv[1]
def dump(*args):
    return subprocess.check_output([str(aapt), "dump", *args, apk], text=True)
badging = dump("badging")
assert "name='br.com.salaopremium.cliente'" in badging, "Package incorreto"
assert "versionName='1.0.12-qa'" in badging, "APK antigo"
manifest = subprocess.check_output([str(aapt), "dump", "xmltree", apk, "AndroidManifest.xml"], text=True)
assert "br.com.salaopremium.cliente" in manifest and "/callback" in manifest and "android.intent.category.BROWSABLE" in manifest, "Retorno OAuth ausente"
resources = dump("resources")
assert "mipmap/sp_launcher" in resources, "Launcher oficial ausente"
assert "drawable/sp_launcher_foreground" in resources, "Camada oficial ausente"
with ZipFile(apk) as z:
    assert any("sp_launcher" in p for p in z.namelist()), "Recursos próprios não empacotados"
    assert any(p.endswith(".css") and b'data-customer-native' in z.read(p) for p in z.namelist() if p.startswith("assets/public/")), "CSS nativo não empacotado"
print("APK_VERIFIED: br.com.salaopremium.cliente / 1.0.12-qa / logo própria / estrutura nativa")
