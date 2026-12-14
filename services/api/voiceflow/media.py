import asyncio
import io
import struct
import wave
from pathlib import Path
from tempfile import TemporaryDirectory

from .config import settings


class MediaError(Exception):
    pass


def demuxer(data: bytes) -> str:
    if data[:4] == b"RIFF" and data[8:12] == b"WAVE":
        return "wav"
    if data.startswith(b"fLaC"):
        return "flac"
    if data.startswith(b"OggS"):
        return "ogg"
    if data.startswith(b"\x1a\x45\xdf\xa3"):
        return "matroska"
    if data[4:8] == b"ftyp":
        return "mov"
    if data.startswith(b"ID3") or len(data) > 1 and data[0] == 255 and data[1] & 224 == 224:
        return "mp3"
    raise MediaError("Upload a WAV, MP3, M4A, FLAC, WebM or OGG recording.")


async def communicate(command: list[str], data: bytes | None, timeout: float) -> tuple[bytes, int]:
    process = await asyncio.create_subprocess_exec(
        *command,
        stdin=asyncio.subprocess.PIPE if data is not None else asyncio.subprocess.DEVNULL,
        stdout=asyncio.subprocess.PIPE,
        stderr=asyncio.subprocess.DEVNULL,
    )
    try:
        stdout, _ = await asyncio.wait_for(process.communicate(data), timeout)
    except (TimeoutError, asyncio.CancelledError):
        if process.returncode is None:
            process.kill()
        await process.wait()
        raise
    return stdout, process.returncode


async def normalize(data: bytes) -> tuple[bytes, float]:
    config = settings()
    if not data or len(data) > config.max_upload_bytes:
        raise MediaError("Audio must be non-empty and within the upload limit.")
    media = demuxer(data)
    base = [config.ffmpeg_binary, "-nostdin", "-v", "error", "-xerror"]
    options = [
        "-map",
        "0:a:0",
        "-vn",
        "-sn",
        "-dn",
        "-threads",
        "1",
        "-t",
        str(config.max_audio_seconds + 1),
        "-ac",
        "1",
        "-ar",
        "16000",
        "-f",
        "s16le",
        "pipe:1",
    ]
    try:
        if media == "mov":
            # Some M4A recordings have metadata at the end and require a seekable input.
            with TemporaryDirectory(prefix="voiceflow-media-") as directory:
                path = Path(directory, "recording.m4a")
                path.write_bytes(data)
                command = (
                    base
                    + [
                        "-protocol_whitelist",
                        "file,pipe",
                        "-f",
                        "mov",
                        "-enable_drefs",
                        "0",
                        "-use_absolute_path",
                        "0",
                        "-i",
                        str(path),
                    ]
                    + options
                )
                pcm, status = await communicate(command, None, 20)
        else:
            command = base + ["-protocol_whitelist", "pipe", "-f", media, "-i", "pipe:0"] + options
            pcm, status = await communicate(command, data, 20)
    except TimeoutError:
        raise MediaError("Audio decoding timed out.") from None
    if status or not pcm or len(pcm) % 2:
        raise MediaError("The recording could not be decoded. Try exporting as WAV.")
    duration = len(pcm) / 32000
    if not 0.15 <= duration <= config.max_audio_seconds:
        raise MediaError(f"Record between 0.15 and {config.max_audio_seconds} seconds of audio.")
    if max(abs(frame[0]) for frame in struct.iter_unpack("<h", pcm)) < 40:
        raise MediaError("The recording is silent. Check your microphone and try again.")
    target = io.BytesIO()
    with wave.open(target, "wb") as output:
        output.setparams((1, 2, 16000, 0, "NONE", "not compressed"))
        output.writeframes(pcm)
    return target.getvalue(), duration
