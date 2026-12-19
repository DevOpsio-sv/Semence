#!/usr/bin/env python3
"""Download manifest-listed public image files into a local staging directory.
Run only with merchant approval for reuse. No deployment or production writes.
Python 3.10+ standard library, no credentials. Default sequential throttling.
"""
import argparse, csv, hashlib, json, os, time
from pathlib import Path
from urllib.parse import urlparse
from urllib.request import build_opener, HTTPRedirectHandler, Request
from urllib.error import HTTPError

MAX_BYTES = 20 * 1024 * 1024
ALLOWED_HOST = "semence.bg"
ALLOWED_MIME = {"image/jpeg": ".jpg", "image/png": ".png", "image/webp": ".webp", "image/gif": ".gif", "image/avif": ".avif"}

class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--manifest", type=Path, default=Path(__file__).with_name("media_manifest.csv"))
    parser.add_argument("--out", type=Path, required=True)
    parser.add_argument("--limit", type=int)
    parser.add_argument("--delay", type=float, default=1.0)
    args = parser.parse_args()
    if args.delay < 0.75 or (args.limit is not None and args.limit < 1):
        parser.error("Use --delay >= 0.75 and positive --limit.")
    rows = list(csv.DictReader(args.manifest.open(encoding="utf-8-sig", newline="")))
    args.out.mkdir(parents=True, exist_ok=True)
    opener = build_opener(NoRedirect())
    results = []
    for row in rows[:args.limit]:
        uid = int(row["source_product_id"]); iid = int(row["source_image_id"])
        url = row["source_image_url"]
        parsed = urlparse(url)
        if parsed.scheme != "https" or parsed.netloc != ALLOWED_HOST or not parsed.path.startswith("/wp-content/uploads/"):
            raise ValueError(f"Unapproved image source: {url}")
        record = {"source_product_id": uid, "source_image_id": iid, "source_url": url}
        try:
            request = Request(url, headers={"User-Agent": "Semence-Catalog-Migration/1.0"})
            with opener.open(request, timeout=30) as resp:
                mime = resp.headers.get_content_type()
                if mime not in ALLOWED_MIME:
                    raise ValueError(f"Unexpected MIME type: {mime}")
                data = resp.read(MAX_BYTES + 1)
            if not data or len(data) > MAX_BYTES:
                raise ValueError("Empty file or size limit exceeded")
            signatures = {"image/jpeg":data.startswith(b"\xff\xd8\xff"),"image/png":data.startswith(b"\x89PNG\r\n\x1a\n"),"image/webp":data.startswith(b"RIFF") and data[8:12]==b"WEBP","image/gif":data.startswith((b"GIF87a",b"GIF89a")),"image/avif":b"ftypavif" in data[:32] or b"ftypavis" in data[:32]}
            if not signatures[mime]:
                raise ValueError("Image signature does not match MIME")
            target = args.out / f"wc-{uid}-{iid}{ALLOWED_MIME[mime]}"
            digest = hashlib.sha256(data).hexdigest()
            if target.exists():
                if hashlib.sha256(target.read_bytes()).hexdigest() != digest:
                    raise ValueError(f"Existing file differs; preserve it: {target}")
            else:
                with target.open("xb") as f:
                    f.write(data)
            record.update(status="ok", filename=target.name, bytes=len(data), sha256=digest, mime=mime)
        except (HTTPError, OSError, ValueError) as e:
            record.update(status="error", error=str(e))
            if isinstance(e, HTTPError) and e.code in {401,403,429,503}:
                results.append(record)
                print("Access denied or rate limited; stopping without retry.")
                break
        results.append(record)
        print(f'{len(results)}/{len(rows)} {uid}/{iid} {record["status"]}', flush=True)
        time.sleep(args.delay)
    report = args.out / f"downloads-{time.time_ns()}.json"
    report.write_text(json.dumps(results, ensure_ascii=False, indent=2)+"\n", encoding="utf-8")
    print(f"Report: {report}; successful={sum(r['status']=='ok' for r in results)}")
    expected = len(rows[:args.limit])
    if len(results) != expected or any(r["status"] != "ok" for r in results):
        raise SystemExit(1)

if __name__ == "__main__":
    main()
