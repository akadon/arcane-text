import argparse
import hashlib
import os
import sys
import time
import urllib.error
import urllib.request

FILES = [
    (
        "Ideogram-4.6-dev-Q4_K_M.gguf",
        "https://huggingface.co/Abiray/Ideogram-4.6-dev-GGUF/resolve/main/Ideogram-4.6-dev-Q4_K_M.gguf",
        6182887808,
        "models/unet",
        "bb678b200a01caff45cfe95c4b63adf27d27bb02c563a726a6ca09e409fc9df3",
    ),
    (
        "qwen3vl_8b_int8_convrot.safetensors",
        "https://huggingface.co/pxyllvr/qwen3vl_8b_int8_convrot/resolve/main/qwen3vl_8b_int8_convrot.safetensors",
        9350798360,
        "models/text_encoders",
        "8bfd0f6e12abf2d2d697ecc888e5e90b0d6741d6708f05799f53afa560452e8f",
    ),
    (
        "flux2-vae.safetensors",
        "https://huggingface.co/Comfy-Org/Ideogram-4/resolve/main/vae/flux2-vae.safetensors",
        336211292,
        "models/vae",
        "868fe7b343cc8f3a19dbcfcafbc3d5f888802be3f89bd81b65b3621a066ce8f3",
    ),
]


def human(value):
    return f"{value / (1024 ** 3):.2f} GiB"


def sha256_file(path):
    digest = hashlib.sha256()
    with open(path, "rb") as handle:
        while True:
            chunk = handle.read(8 * 1024 * 1024)
            if not chunk:
                break
            digest.update(chunk)
    return digest.hexdigest()


def download(url, path, total, expected):
    if os.path.exists(path):
        current = os.path.getsize(path)
        if current == total:
            actual = sha256_file(path)
            if actual == expected:
                print(f"[download] verified {path}", flush=True)
                return
            print(f"[download] checksum mismatch, removing {path}", flush=True)
            os.remove(path)
        else:
            print(f"[download] partial {human(current)} / {human(total)}, resuming", flush=True)
        current = os.path.getsize(path) if os.path.exists(path) else 0
    else:
        current = 0

    attempts = 0
    while attempts < 40:
        attempts += 1
        headers = {"User-Agent": "arcane-text-setup/1.0"}
        if current:
            headers["Range"] = f"bytes={current}-"
        mode = "ab" if current else "wb"
        started = time.monotonic()
        before = current
        try:
            req = urllib.request.Request(url, headers=headers)
            with urllib.request.urlopen(req, timeout=120) as response:
                if current and response.status != 206:
                    print("[download] server ignored Range; restarting cleanly", flush=True)
                    current = 0
                    mode = "wb"
                length = response.headers.get("Content-Length")
                if length and current == 0 and int(length) != total:
                    raise RuntimeError(f"unexpected content length {length}, expected {total}")
                with open(path, mode) as output:
                    while True:
                        chunk = response.read(4 * 1024 * 1024)
                        if not chunk:
                            break
                        output.write(chunk)
                        current += len(chunk)
                        if current > total:
                            raise RuntimeError(f"download exceeded expected size ({current} > {total})")
                        if current - before >= 256 * 1024 * 1024 or current == total:
                            elapsed = max(time.monotonic() - started, 0.001)
                            rate = (current - before) / elapsed / (1024 ** 2)
                            pct = current * 100 / total
                            print(
                                f"[download] {os.path.basename(path)} {pct:5.1f}% "
                                f"{human(current)} / {human(total)} ({rate:.1f} MiB/s)",
                                flush=True,
                            )
                            before = current
            if current == total:
                print("[download] verifying sha256", flush=True)
                actual = sha256_file(path)
                if actual == expected:
                    print(f"[download] complete {path}", flush=True)
                    return
                raise RuntimeError(f"sha256 mismatch {actual} != {expected}")
            print(f"[download] short read {current}/{total}; resuming", flush=True)
        except Exception as error:
            print(f"[download] attempt {attempts} failed: {error}", flush=True)
            if os.path.exists(path):
                current = os.path.getsize(path)
            if current > total:
                os.remove(path)
                current = 0
            if attempts >= 40:
                raise
            time.sleep(min(5 * attempts, 30))

    raise RuntimeError(f"could not download {url}")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--comfy", default=r"C:\ComfyUI")
    args = parser.parse_args()
    for name, url, total, folder, expected in FILES:
        path = os.path.join(args.comfy, folder, name)
        os.makedirs(os.path.dirname(path), exist_ok=True)
        download(url, path, total, expected)
    return 0


if __name__ == "__main__":
    sys.exit(main())
