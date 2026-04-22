import json
import math
import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent
AUDIO_DIR = (BASE_DIR / "../content/sounds").resolve()

SFX_DIR = AUDIO_DIR / "SFX"
AMBIENCE_DIR = AUDIO_DIR / "Ambience"

OUTPUT_FILE = BASE_DIR / "keybinds.json"

SFX_KEYS = list("QWERTYUIOPASDFGHJKLZXCVBNM1234567890")
AMBIENCE_KEYS = (
    [f"Ctrl+Alt+Shift+F{i}" for i in range(1, 13)] +
    [f"Ctrl+Alt+F{i}" for i in range(1, 13)] +
    [f"Ctrl+Shift+F{i}" for i in range(1, 13)] +
    [f"Alt+Shift+F{i}" for i in range(1, 13)] +
    [f"Ctrl+Alt+Shift+{c}" for c in "QWERTYUIOPASDFGHJKLZXCVBNM"] +
    [f"Ctrl+Alt+{c}" for c in "QWERTYUIOPASDFGHJKLZXCVBNM"]
)

def get_all_wavs(folder: Path) -> list[str]:
    files: list[str] = []
    if not folder.exists():
        return files

    for root, _, filenames in os.walk(folder):
        for filename in filenames:
            if filename.lower().endswith((".wav", ".mp3")):
                full = Path(root) / filename
                rel = full.relative_to(folder).as_posix()
                files.append(rel)

    return sorted(files)


def build_sfx() -> dict:
    result: dict = {}
    categories = sorted([d.name for d in SFX_DIR.iterdir() if d.is_dir()]) if SFX_DIR.exists() else []

    for category in categories:
        wavs = get_all_wavs(SFX_DIR / category)
        total_pages = max(1, math.ceil(len(wavs) / len(SFX_KEYS)))
        pages: dict = {}

        for page_index in range(total_pages):
            page_name = f"page_{page_index + 1}"
            start = page_index * len(SFX_KEYS)
            end = start + len(SFX_KEYS)
            page_wavs = wavs[start:end]

            pages[page_name] = {}
            for sound_index, wav in enumerate(page_wavs):
                clean_path = str(Path(wav).with_suffix(""))
                pages[page_name][clean_path] = {
                    "path": clean_path,
                    "loop": False,
                    "key": SFX_KEYS[sound_index]
                }

        result[category] = {"pages": pages}

    return result


def build_ambience() -> dict:
    result: dict = {}
    wavs = get_all_wavs(AMBIENCE_DIR)

    if len(wavs) > len(AMBIENCE_KEYS):
        raise Exception(
            f"Te veel ambience tracks ({len(wavs)}). "
            f"Er zijn maar {len(AMBIENCE_KEYS)} ambience keybinds beschikbaar."
        )

    for index, wav in enumerate(wavs):
        clean_path = str(Path(wav).with_suffix(""))
        name = Path(clean_path).name

        result[name] = {
            "path": clean_path,
            "loop": True,
            "keybind": AMBIENCE_KEYS[index]
        }

    return result


data = {
    "sounds": build_sfx(),
    "ambience": build_ambience()
}

with open(OUTPUT_FILE, "w", encoding="utf-8") as f:
    json.dump(data, f, indent=4, ensure_ascii=False)

print(f"Klaar: {OUTPUT_FILE}")