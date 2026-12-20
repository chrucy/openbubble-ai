"""Download the pinned, standalone MLX model for local inference (Apple Silicon)."""
import concurrent.futures
import hashlib
from pathlib import Path
import subprocess

REV = "9c4f5209e57b31f4b9dfba735de3fb983739c9cc"
BASE = f"https://huggingface.co/mlx-community/Qwen3-VL-2B-Instruct-4bit/resolve/{REV}"
DEST = Path(__file__).resolve().parents[1] / ".local" / "qwen3-vl-2b"
HASHES = {
    "model.safetensors": "4750d95a2162829e127a94e83ac350d498d02070aab216c4687da48804a06ffb",
    "tokenizer.json": "aeb13307a71acd8fe81861d94ad54ab689df773318809eed3cbe794b4492dae4",
}
FILES = [*HASHES, "config.json", "generation_config.json", "chat_template.jinja",
         "preprocessor_config.json", "video_preprocessor_config.json", "chat_template.json",
         "model.safetensors.index.json", "tokenizer_config.json", "special_tokens_map.json",
         "merges.txt", "vocab.json", "added_tokens.json"]

def verify(path, name):
    if name not in HASHES:
        return path.stat().st_size > 0
    with path.open("rb") as fp:
        return hashlib.file_digest(fp, "sha256").hexdigest() == HASHES[name]

def fetch(name):
    path = DEST / name
    if path.exists() and verify(path, name):
        return
    temp = DEST / (name + ".part")
    if name in HASHES and temp.exists() and verify(temp, name):
        temp.replace(path)
        return
    subprocess.run(["curl", "-fsSL", "-C", "-", "--retry", "4", "--connect-timeout", "20",
                    "--speed-limit", "128", "--speed-time", "60", "-o", str(temp),
                    f"{BASE}/{name}"], check=True)
    if not verify(temp, name):
        temp.unlink()
        raise ValueError(f"Download verification failed: {name}")
    temp.replace(path)
    print(name, "✓", flush=True)

if __name__ == "__main__":
    DEST.mkdir(exist_ok=True, parents=True)
    with concurrent.futures.ThreadPoolExecutor(4) as pool:
        list(pool.map(fetch, FILES))
