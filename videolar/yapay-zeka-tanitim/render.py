import sys
sys.path.insert(0, "/home/user/Efe")
from tools.video.video_compose import VideoCompose
P = "/home/user/Efe/projects/yapay-zeka-tanitim"
final = len(sys.argv) > 1 and sys.argv[1] == "final"
b = {"entry": P+"/index.tsx", "composition_id": "YapayZekaTanitim", "props_path": P+"/artifacts/props.json",
     "public_dir": P+"/public", "art_direction": P+"/art-direction.md", "crf": 18 if final else 23, "concurrency": 4}
if not final: b["scale"] = 0.5
r = VideoCompose().execute({"operation": "render",
    "output_path": P + ("/renders/final.mp4" if final else "/renders/draft.mp4"),
    "remotion_browser_executable": "/opt/pw-browsers/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell",
    "edit_decisions": {"render_runtime": "remotion", "composition_mode": "atelier", "bespoke": b}})
print(r.success, r.error)
print({k: v for k, v in (r.data or {}).items() if k not in ("stdout", "stderr")})
