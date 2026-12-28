"""Inspect a pnpm pack archive on Linux without executing or extracting its contents."""
import json
import re
import sys
import tarfile
from pathlib import Path

PROJECT = "https://github.com/SenmuuuuW/dsh-Grind"
LICENSES = {
    "LICENSE": "LICENSE",
    "NOTICE": "NOTICE",
    "licenses/CC-BY-NC-SA-4.0.txt": "licenses/CC-BY-NC-SA-4.0.txt",
    "lib/katex.LICENSE": "src/client/lecture/fonts/LICENSE",
    "lib/react.LICENSE": "node_modules/react/LICENSE",
    "lib/csdiy.LICENSE": "src/host/web/guide-LICENSE",
    "lib/book-reader.LICENSE": "node_modules/pdfjs-dist/LICENSE",
    "lib/cmaps/LICENSE": "node_modules/pdfjs-dist/cmaps/LICENSE",
    **{f"lib/wasm/{name}": f"node_modules/pdfjs-dist/wasm/{name}"
       for name in ["LICENSE_JBIG2", "LICENSE_PDFJS_JBIG2", "LICENSE_OPENJPEG", "LICENSE_PDFJS_OPENJPEG"]},
}
# Image decoders shipped with PDF.js, unchanged.
DECODERS = {f"lib/wasm/{name}": f"node_modules/pdfjs-dist/wasm/{name}" for name in ["jbig2.wasm", "openjpeg.wasm"]}
REQUIRED = set(LICENSES) | set(DECODERS) | {
    "package.json", "README.md", "README.en.md", "cordis.patch.yml", "locale/en.json", "locale/zh.json",
    "lib/host/index.js", "lib/types/host/index.d.ts", "lib/client.js", "lib/share.js", "lib/book-reader.js",
}
# Do not print any matching text. Keep the short, synthetic /home example in PDF.js out of this rule.
# Embedded images are base64, where "/tMP/" can turn up by chance; a real path never follows a letter or digit.
PRIVATE = re.compile(
    rb"(?<![A-Za-z0-9+])(?i:/(?:Users|home|root|tmp|private/(?:tmp|var/folders)|opt/homebrew)/[^/\s]+/|[a-z]:[\\/]+Users[\\/]+)"
    rb"|\b(?:sk-|gh[pousr]_|github_pat_|AKIA|AIza)[\w-]{16,}|-----BEGIN [\w ]*PRIVATE KEY-----"
    rb"|sourceMappingURL=data:"
)


def require(ok, message):
    if not ok:
        raise SystemExit(message)


def inspect(archive):
    cmaps = {"lib/cmaps/" + f.name: f for f in Path("node_modules/pdfjs-dist/cmaps").glob("*.bcmap")}
    require(cmaps, "PDF.js CMaps unavailable")
    # Experiment artwork, copied by subject from the source folder and covered by NOTICE.
    art = {f"lib/lab-art/{f.parent.name}/{f.name}": f for f in Path("src/client/lecture/art").glob("*/*.webp")}
    require(art, "Experiment artwork unavailable")
    cover_names = ["ai", "art", "astronomy", "biology", "business", "chemistry", "code", "economy", "engineering", "geography", "hardware", "history", "language", "law", "life", "math", "medicine", "music", "network", "other", "philosophy", "physics", "psychology", "sport", "stats"]
    covers = {f"lib/art/{name}.webp": Path(f"src/client/ui/art/{name}.webp") for name in cover_names}
    require(covers, "Cover artwork unavailable")
    allowed = REQUIRED | set(cmaps) | set(art) | set(covers)
    # Host JS and declarations must correspond to source modules in this checkout.
    for area in ("host", "model"):
        for src in Path("src", area).rglob("*.ts"):
            js = src.relative_to("src").with_suffix(".js")
            allowed.add("lib/" + js.as_posix())
            allowed.add("lib/types/" + js.with_suffix(".d.ts").as_posix())

    seen = set()
    with tarfile.open(archive, "r:gz") as tgz:
        for member in tgz:
            path = member.name.removeprefix("package/")
            require(member.isfile() and member.name == "package/" + path and path in allowed,
                    "Unexpected file, link or path in package: " + member.name)
            require(path not in seen, "Duplicate archive entry: " + path)
            seen.add(path)
            require(0 < member.size < 32 * 1024 * 1024, "Unexpected entry size: " + path)
            data = tgz.extractfile(member).read()
            if path in cmaps:
                require(data == cmaps[path].read_bytes(), "Unexpected CMap content: " + path)
                continue
            if path in art:
                require(data == art[path].read_bytes(), "Unexpected artwork content: " + path)
                continue
            if path in covers:
                require(data == covers[path].read_bytes(), "Unexpected cover content: " + path)
                continue
            if path in DECODERS:
                require(data == Path(DECODERS[path]).read_bytes(), "Unexpected decoder content: " + path)
                continue
            require(not PRIVATE.search(data), "Check local path, credential or inline source map in " + path)
            if path in LICENSES:
                require(data == Path(LICENSES[path]).read_bytes(), "Mismatched license: " + path)
            if path == "NOTICE":
                for token in ["上善无形", "ZipZipPipe", "https://creativecommons.org/licenses/by-nc-sa/4.0/",
                              "KaTeX", "PDF.js", *set(LICENSES).difference({"NOTICE"})]:
                    require(token.encode() in data, "Incomplete attribution or missing license reference in NOTICE")
            if path == "package.json":
                package = json.loads(data)
                require(package["name"] == "dsh-grind" and package["version"] == json.loads(Path(path).read_text())["version"],
                        "Unexpected package name or version")
                require(package["repository"]["url"] == "git+" + PROJECT + ".git"
                        and package["homepage"] == PROJECT + "#readme" and package["bugs"]["url"] == PROJECT + "/issues",
                        "Wrong project links in package metadata")
                require(package["license"] == "SEE LICENSE IN NOTICE", "Missing mixed-license declaration")
            if path == "lib/share.js":
                require(PROJECT.encode() in data and b"github.com/SenmuuuuW/dsh-diagnostic-tutor" not in data,
                        "Incorrect project link in offline player")
                for name in ["lib/katex.LICENSE", "lib/react.LICENSE"]:
                    require(Path(LICENSES[name]).read_bytes().strip() in data, "Missing offline license: " + name)
                require(b"creativecommons.org/licenses/by-nc-sa/4.0/" in data, "Missing offline artwork attribution")

    missing = (REQUIRED | set(cmaps) | set(art) | set(covers)) - seen
    require(not missing, "Missing package entries: " + ", ".join(sorted(missing)))
    print(f"Checked {len(seen)} entries including {len(cmaps)} CMaps, {len(art)} artwork files and {len(LICENSES)} notice/license files.")


if __name__ == "__main__":
    archives = list(Path(sys.argv[1]).glob("*.tgz"))
    require(len(archives) == 1, "Expected exactly one plugin archive")
    inspect(archives[0])
