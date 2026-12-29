# -*- coding: utf-8 -*-
"""edge-tts 桥：把 stdin 的 UTF-8 文本用指定音色念出来，MP3 字节写到 stdout。

用法: python edge-tts-bridge.py <voice> [rate]   (rate 形如 "+0%" / "-8%")
由 host/lecture/speech.js 调起，失败时退出码非 0。
"""
import asyncio
import sys

import edge_tts


async def run(voice: str, rate: str, text: str) -> None:
    communicate = edge_tts.Communicate(text, voice, rate=rate)
    out = sys.stdout.buffer
    async for chunk in communicate.stream():
        if chunk.get("type") == "audio":
            out.write(chunk["data"])
    out.flush()


def main() -> int:
    voice = sys.argv[1] if len(sys.argv) > 1 else "zh-CN-XiaoxiaoNeural"
    rate = sys.argv[2] if len(sys.argv) > 2 else "+0%"
    text = sys.stdin.buffer.read().decode("utf-8", "replace").strip()
    if not text:
        sys.stderr.write("empty text\n")
        return 2
    try:
        asyncio.run(run(voice, rate, text))
    except Exception as error:  # noqa: BLE001
        sys.stderr.write(f"{type(error).__name__}: {error}\n")
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
