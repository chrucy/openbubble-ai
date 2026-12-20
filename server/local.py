"""Read one page from stdin. Only structured recognition results go to stdout."""
from pathlib import Path
import io
import json
import re
import subprocess
import sys

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[1]
PROMPT = ("Read every row of this image. Transcribe each numbered row exactly, preserving "
          "symbols such as Ø, ±, ×, R and decimal places. One numbered line per row. Output text only.")


def send(**data):
    print(json.dumps(data, ensure_ascii=False), flush=True)


def collect(data):
    # Vision is used for spatial localization. Its raw text often misreads ± as + or 1.
    result = subprocess.run([ROOT / ".local/locate"], input=data, capture_output=True,
                            check=True, timeout=25)
    boxes = [r["box"] for r in json.loads(result.stdout)
             if re.search(r"\d", r["raw"])
             and r["box"][2] - r["box"][0] > .016]
    return sorted(boxes, key=lambda box: box[1])


def patches(image, boxes):
    """Preserve a one-to-one correspondence between original boxes and numbered crops."""
    sheet = Image.new("RGB", (540, 96 * len(boxes)), "white")
    draw = ImageDraw.Draw(sheet)
    for i, (a, b, c, d) in enumerate(boxes):
        tile = image.crop((max(int(image.width*a)-10, 0), max(int(image.height*b)-10, 0),
                           min(int(image.width*c)+10, image.width), min(int(image.height*d)+6, image.height)))
        tile.thumbnail((475, 85))
        if tile.height < 42:
            scale = min(52 / tile.height, 475 / tile.width)
            tile = tile.resize((int(tile.width*scale), int(tile.height*scale)), Image.Resampling.LANCZOS)
        sheet.paste(tile, (80, i*96 + (96 - tile.height)//2))
        draw.text((10, i*96+28), f"{i+1}.", fill="#1964C4", font_size=30)
        draw.line((0, i*96, 540, i*96), fill="#D7DFE6")
    return sheet


def main():
    data = sys.stdin.buffer.read()
    boxes = collect(data)
    if len(boxes) > 60:
        send(error="文字过多，请裁剪图纸，单次最多处理 60 个数字区域。")
        return
    if not boxes:
        send(labels=[], missed=0)
        return
    send(stage="正在加载本地视觉模型")
    from mlx_vlm import load, generate
    from mlx_vlm.prompt_utils import apply_chat_template
    image = Image.open(io.BytesIO(data)).convert("RGB")
    model, processor = load(str(ROOT / ".local/qwen3-vl-2b"))
    prompt = apply_chat_template(processor, model.config, PROMPT, num_images=1)
    labels = []
    for start in range(0, len(boxes), 12):
        batch = boxes[start:start+12]
        send(stage=f"正在识别文字区域 {start+1}–{start+len(batch)} / {len(boxes)}")
        response = generate(model, processor, prompt=prompt, image=[patches(image, batch)],
                            max_tokens=48 + 20*len(batch), temperature=0, verbose=False)
        rows = {}
        for line in response.text.splitlines():
            match = re.fullmatch(r"\s*(\d{1,2})[.、:)]\s*(.{1,64})", line)
            if match and 1 <= int(match[1]) <= len(batch):
                rows.setdefault(int(match[1])-1, match[2])
        labels += [dict(raw=text, box=batch[i]) for i, text in rows.items()]
    send(labels=labels, missed=len(boxes) - len(labels))


if __name__ == "__main__":
    main()
