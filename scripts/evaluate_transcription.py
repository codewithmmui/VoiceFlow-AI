"""Generate test recordings with eSpeak NG or evaluate recorded provider responses."""
import argparse
import json
import math
import re
import subprocess
import tempfile
import unicodedata
from pathlib import Path

FIXTURES = Path(__file__).resolve().parents[1] / "tests/transcription-evaluation/fixtures.json"


def generate(output):
    output.mkdir(parents=True, exist_ok=True)
    filters = {
        "quiet": ["-af", "volume=0.10"],
        "noise": [
            "-f", "lavfi", "-i", "anoisesrc=color=pink:amplitude=0.04:seed=81",
            "-filter_complex", "amix=inputs=2:duration=first",
        ],
    }
    for fixture in json.loads(FIXTURES.read_text(encoding="utf-8")):
        with tempfile.TemporaryDirectory() as directory:
            intermediate = Path(directory, "voice.wav")
            subprocess.run([
                "espeak-ng", "-v", fixture["voice"], "-s", str(fixture.get("rate", 155)), "-w", str(intermediate),
                fixture["spoken"],
            ], check=True)
            subprocess.run([
                "ffmpeg", "-nostdin", "-loglevel", "error", "-y", "-i", str(intermediate),
                *filters.get(fixture.get("effect"), []), "-ac", "1", "-ar", "16000",
                str(output / f"{fixture['id']}.wav"),
            ], check=True)


def normalized(text):
    return " ".join("".join(
        character if unicodedata.category(character)[0] in "LMN" else " "
        for character in unicodedata.normalize("NFC", text.casefold())
    ).split())


def edits(reference, actual):
    previous = list(range(len(actual) + 1))
    for index, element in enumerate(reference, 1):
        row = [index]
        for other, value in enumerate(actual, 1):
            row.append(min(row[-1] + 1, previous[other] + 1, previous[other - 1] + (element != value)))
        previous = row
    return previous[-1]


def evaluate(results):
    by_id = {row["id"]: row for row in json.loads(results.read_text(encoding="utf-8"))}
    fixtures = json.loads(FIXTURES.read_text(encoding="utf-8"))
    latencies = []
    misses = term_hits = term_count = numeric_hits = numeric_count = formatting_hits = formatting_count = 0
    word_errors = words = char_errors = chars = 0
    per_language = {}
    for fixture in fixtures:
        row = by_id.get(fixture["id"], {})
        raw = normalized(row.get("raw", "") or "")
        reference = normalized(fixture["reference"])
        formatting_reference = fixture.get("formatted_reference")
        formatted = normalized(row.get("formatted", "") or "")
        misses += int(not raw)
        word_delta, char_delta = edits(reference.split(), raw.split()), edits(reference, raw)
        word_errors += word_delta
        char_errors += char_delta
        words += len(reference.split())
        chars += len(reference)
        language = per_language.setdefault(fixture["language"], {"word_errors": 0, "words": 0})
        language["word_errors"] += word_delta
        language["words"] += len(reference.split())
        for term in fixture.get("terms", []):
            term_count += 1
            term_hits += int(f" {normalized(term)} " in f" {raw} ")
        for number in fixture.get("numbers", []):
            numeric_count += 1
            numeric_hits += int(number in re.findall(r"\d+", raw))
        if formatting_reference is not None:
            formatting_count += 1
            formatting_hits += int(formatted == normalized(formatting_reference))
        latency = row.get("latency_ms")
        if isinstance(latency, (int, float)) and math.isfinite(latency) and latency >= 0:
            latencies.append(latency)
    latencies.sort()
    percentiles = {f"p{percent}": latencies[math.ceil(len(latencies) * percent / 100) - 1]
                   for percent in (50, 95, 99)} if latencies else {}
    print(json.dumps({
        "fixtures": len(fixtures),
        "word_error_rate": word_errors / words,
        "character_error_rate": char_errors / chars,
        "failure_rate": misses / len(fixtures),
        "term_accuracy": term_hits / term_count,
        "numeric_preservation": numeric_hits / numeric_count,
        "explicit_formatting_accuracy": formatting_hits / formatting_count,
        "latency_ms": percentiles,
        "languages": {key: {"word_error_rate": value["word_errors"] / value["words"], **value}
                      for key, value in per_language.items()},
    }, indent=2))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="operation", required=True)
    commands.add_parser("generate").add_argument("output", type=Path)
    commands.add_parser("evaluate").add_argument("results", type=Path)
    args = parser.parse_args()
    if args.operation == "generate":
        generate(args.output)
    else:
        evaluate(args.results)


if __name__ == "__main__":
    main()
