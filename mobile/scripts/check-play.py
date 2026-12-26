"""Inspect a Play APK or an AAB and its generated universal APK."""
import os
from pathlib import Path
import subprocess
import sys
import tempfile
from xml.etree import ElementTree
from zipfile import ZipFile

ANDROID = "{http://schemas.android.com/apk/res/android}"
PACKAGE = "app.trackcrow.mobile"
ALLOWED = {
    "android.permission.INTERNET", "android.permission.ACCESS_NETWORK_STATE",
    "android.permission.ACCESS_COARSE_LOCATION", "android.permission.ACCESS_FINE_LOCATION",
    "android.permission.ACCESS_BACKGROUND_LOCATION", "android.permission.RECEIVE_SMS",
    "android.permission.WAKE_LOCK",
    "android.permission.VIBRATE", PACKAGE + ".DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION",
}
# Google Play asks for 16 KB pages on 64-bit devices only; the NDK keeps 32-bit libraries at 4 KB.
PAGE_16K_ABIS = {"arm64-v8a", "x86_64"}


def output(*args):
    return subprocess.check_output(args, text=True)


def check_manifest(xml):
    root = ElementTree.fromstring(xml)
    app = root.find("application")
    target = int(root.find("uses-sdk").get(ANDROID + "targetSdkVersion"))
    permissions = {node.get(ANDROID + "name") for node in root if node.tag.startswith("uses-permission")}
    print("Target SDK", target, "Permissions", sorted(permissions))
    if root.get("package") != PACKAGE or target < 36:
        raise SystemExit("Unexpected package or target SDK below 36")
    if app.get(ANDROID + "debuggable", "false") != "false":
        raise SystemExit("Debuggable build")
    if permissions - ALLOWED or "android.permission.INTERNET" not in permissions:
        raise SystemExit(f"Review permission inventory. Unexpected permissions: {permissions - ALLOWED}")


def check_libraries(artifact, temp):
    abis = set()
    with ZipFile(artifact) as archive:
        for name in archive.namelist():
            if not name.endswith(".so"):
                continue
            abi = Path(name).parent.name
            abis.add(abi)
            if abi not in PAGE_16K_ABIS:
                continue
            library = temp / "library.so"
            library.write_bytes(archive.read(name))
            loads = [line.split() for line in output("readelf", "-lW", library).splitlines()
                     if line.strip().startswith("LOAD ")]
            if not loads or any(int(row[-1], 0) < 16384 for row in loads):
                raise SystemExit(f"Missing or misaligned ELF load segments in {name}")
    if "arm64-v8a" not in abis or ("x86" in abis and "x86_64" not in abis):
        raise SystemExit(f"Missing 64-bit ABI in {abis}")


def check_kept_resources(apk):
    # expo-sharing reads this by name. Resource shrinking drops it unless the keep file holds it.
    scheme = subprocess.run(
        ["apkanalyzer", "resources", "value", "--config", "default", "--type", "string", "--name", "share_into_scheme", apk],
        capture_output=True, text=True,
    ).stdout.strip()
    if not scheme:
        raise SystemExit("share_into_scheme is missing, so sharing a message to the app would do nothing")


def check(artifact, temp):
    apk = artifact
    if artifact.suffix == ".aab":
        tool = ["java", "-jar", os.environ["BUNDLETOOL_JAR"]]
        bundle = f"--bundle={artifact}"
        check_manifest(output(*tool, "dump", "manifest", bundle))
        if "PAGE_ALIGNMENT_16K" not in output(*tool, "dump", "config", bundle):
            raise SystemExit("Bundle does not request 16 KB alignment")
        archive = temp / "universal.apks"
        subprocess.run([*tool, "build-apks", bundle, "--mode=universal", f"--output={archive}"], check=True)
        with ZipFile(archive) as apks:
            apk = Path(apks.extract("universal.apk", temp))
    check_manifest(output("apkanalyzer", "manifest", "print", apk))
    check_kept_resources(apk)
    subprocess.run(["zipalign", "-c", "-P", "16", "4", apk], check=True)
    check_libraries(artifact, temp)
    print("Play artifact checks passed")


if __name__ == "__main__":
    if len(sys.argv) != 2 or Path(sys.argv[1]).suffix not in {".apk", ".aab"}:
        raise SystemExit("Usage: check-play.py file.apk|file.aab")
    with tempfile.TemporaryDirectory() as directory:
        check(Path(sys.argv[1]).resolve(), Path(directory))
