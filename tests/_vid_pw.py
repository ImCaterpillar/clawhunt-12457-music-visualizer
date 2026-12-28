# -*- coding: utf-8 -*-
"""Real headless Chromium end-to-end verifier for #12457 (spawned by offline_render_test.mjs)."""
import functools
import http.server
import json
import os
import socketserver
import sys
import tempfile
import threading
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
SHOTS = ROOT / "evidence" / "screenshots"
ANCHORS = [0.0, 1.875, 4.0, 7.5, 8.0, 9.375, 11.0, 12.1875, 14.0, 15.5, 16.0, 17.0, 18.0, 19.0, 19.6875, 19.95]


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def main():
    SHOTS.mkdir(parents=True, exist_ok=True)
    handler = functools.partial(QuietHandler, directory=str(ROOT))
    socketserver.TCPServer.allow_reuse_address = True
    httpd = socketserver.TCPServer(("127.0.0.1", 0), handler)
    port = httpd.server_address[1]
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    console_errors = []
    results = {}
    try:
        with sync_playwright() as pw:
            browser = pw.chromium.launch(headless=True, args=["--autoplay-policy=no-user-gesture-required"])
            page = browser.new_page(viewport={"width": 1280, "height": 900}, accept_downloads=True)
            page.on("console", lambda m: console_errors.append(m.text) if m.type == "error" else None)
            page.on("pageerror", lambda e: console_errors.append(str(e)))
            page.goto(f"http://127.0.0.1:{port}/reference/index.html", wait_until="networkidle")
            page.wait_for_function("window.__viz && document.querySelector('[data-testid=bpm-readout]').textContent.includes('128')", timeout=20000)
            results["bpmText"] = page.locator("[data-testid=bpm-readout]").inner_text()

            anchors = []
            for t in ANCHORS:
                info = page.evaluate("""(t) => {
                  window.__viz.seek(t);
                  const c = document.getElementById('stage');
                  const d = c.getContext('2d').getImageData(0,0,c.width,c.height).data;
                  let nb = 0, r=0, g=0, b=0;
                  for (let i=0;i<d.length;i+=4){ if(d[i]+d[i+1]+d[i+2] > 24) nb++; r+=d[i]; g+=d[i+1]; b+=d[i+2]; }
                  const n = d.length/4;
                  const ps = window.__viz.getState().lastParticles || [];
                  const inBounds = ps.every(p => p.x >= 20 && p.x <= c.width-20 && p.y >= 20 && p.y <= c.height-20);
                  return {t, ratio: nb/n, r: r/n, g: g/n, b: b/n, redRatio: r/Math.max(1,r+g+b), inBounds, count: ps.length, palette: window.__viz.paletteAt(t).hex};
                }""", t)
                assert info["ratio"] > 0.10, f"anchor {t} nonblack too low: {info}"
                assert info["inBounds"] and info["count"] == 240, f"particles out of bounds at {t}: {info}"
                anchors.append(info)
            preR = sum(a["redRatio"] for a in anchors if a["t"] < 8.0) / 4
            postR = sum(a["redRatio"] for a in anchors if 8.0 <= a["t"] < 16.0) / 6
            assert postR > preR + 0.06 and postR > preR * 1.35, f"act2 red shift insufficient pre={preR} post={postR}"
            assert page.evaluate("window.__viz.paletteAt(7.999).hex !== window.__viz.paletteAt(8.0).hex && window.__viz.paletteAt(15.999).hex !== window.__viz.paletteAt(16.0).hex")
            results["anchors"] = anchors
            results["redRatioAct1"] = round(preR, 4)
            results["redRatioAct2"] = round(postR, 4)

            det = page.evaluate("""() => {
              function fnv(arr){ let h=0x811c9dc5; for(let i=0;i<arr.length;i+=4){ h ^= arr[i]; h = Math.imul(h, 0x01000193)>>>0; } return h.toString(16); }
              const ts = [1.234, 8.5, 17.75], runs = {};
              for (const t of ts){ const s = new Set(); for(let k=0;k<20;k++) s.add(fnv(window.__viz.renderFrameAt(t))); runs[t]=s.size; }
              return runs;
            }""")
            assert all(v == 1 for v in det.values()), f"non-deterministic renders: {det}"
            results["determinismRuns"] = det

            page.select_option('[data-testid="preset"]', "mandala")
            assert page.evaluate("window.__viz.getState().preset") == "mandala"
            page.evaluate("""() => { const el=document.querySelector('[data-testid=seek]'); el.value='8.0'; el.dispatchEvent(new Event('input',{bubbles:true})); }""")
            assert abs(page.evaluate("window.__viz.getState().t") - 8.0) < 1e-6
            page.evaluate("""() => { const el=document.querySelector('[data-testid=phase-scale]'); el.value='1.75'; el.dispatchEvent(new Event('input',{bubbles:true})); }""")
            page.click('[data-testid="save-params"]')
            saved = page.evaluate("window.__viz.getState().phaseScale")
            page.evaluate("""() => { const el=document.querySelector('[data-testid=phase-scale]'); el.value='0.55'; el.dispatchEvent(new Event('input',{bubbles:true})); }""")
            page.click('[data-testid="load-params"]')
            restored = page.evaluate("window.__viz.getState().phaseScale")
            assert abs(restored - saved) < 1e-9 and abs(restored - 1.75) < 1e-9, f"phaseScale restore failed {saved} -> {restored}"
            results["phaseScaleRestored"] = restored

            with page.expect_download(timeout=30000) as dl_info:
                page.click('[data-testid="export-webm"]')
            dl = dl_info.value
            target = Path(tempfile.gettempdir()) / dl.suggested_filename
            dl.save_as(str(target))
            data = target.read_bytes()
            magic = data[:4].hex()
            assert len(data) > 1000 and magic == "1a45dfa3" and dl.suggested_filename.startswith("visual_") and dl.suggested_filename.endswith(".webm"), f"bad webm {dl.suggested_filename} {len(data)} {magic}"
            results["webm"] = {"name": dl.suggested_filename, "bytes": len(data), "magic": magic}

            for t, name in [(4.0, "act1.png"), (10.0, "act2.png"), (18.0, "act3.png")]:
                page.evaluate(f"window.__viz.seek({t})")
                page.locator("#stage").screenshot(path=str(SHOTS / name))
            results["consoleErrors"] = console_errors
            assert len(console_errors) == 0, f"console errors: {console_errors}"
            browser.close()
    finally:
        httpd.shutdown()
    results["ok"] = True
    print("RESULT_JSON:" + json.dumps(results))


if __name__ == "__main__":
    main()
