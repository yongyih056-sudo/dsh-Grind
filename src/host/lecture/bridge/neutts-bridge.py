# -*- coding: utf-8 -*-
"""NeuTTS Mini 1 桥：把 stdin 的 UTF-8 文本用指定内置音色念出来，WAV 字节写到 stdout。

用法: python neutts-bridge.py <voice> [language]
内置中文音色: mei(女) / wei(男) / hao(男)
由 host/lecture/speech.js 调起，失败时退出码非 0。
"""
import io
import os
import sys

os.environ.setdefault("NEUTTS_TELEMETRY", "0")


def main() -> int:
    voice = sys.argv[1] if len(sys.argv) > 1 else "mei"
    language = sys.argv[2] if len(sys.argv) > 2 else "zh"
    text = sys.stdin.buffer.read().decode("utf-8", "replace").strip()
    if not text:
        sys.stderr.write("empty text\n")
        return 2
    try:
        import soundfile as sf
        from neutts import NeuTTSMini

        tts = NeuTTSMini()
        wav = tts.infer(text, speaker=voice, language=language)
        buf = io.BytesIO()
        sf.write(buf, wav, tts.sample_rate, format="WAV", subtype="PCM_16")
        sys.stdout.buffer.write(buf.getvalue())
        sys.stdout.buffer.flush()
    except Exception as error:  # noqa: BLE001
        sys.stderr.write(f"{type(error).__name__}: {error}\n")
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
