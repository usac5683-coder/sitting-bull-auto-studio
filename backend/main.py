import os
import re
import shutil
import subprocess
import threading
import time
import uuid
from pathlib import Path
from urllib.parse import urlparse

from fastapi import FastAPI, Header, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from pydantic import BaseModel, HttpUrl

ROOT = Path(os.getenv("CLIP_WORKDIR", "/tmp/ai-clip-studio"))
ROOT.mkdir(parents=True, exist_ok=True)
API_KEY = os.getenv("APP_API_KEY", "").strip()
app = FastAPI(title="AI Clip Studio Live API", version="0.1.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["GET", "POST", "DELETE"],
    allow_headers=["*"],
)
lock = threading.Lock()
job = {"id": None, "status": "idle", "message": "No live job", "clips": [], "started_at": None}
worker = None
stop_event = threading.Event()
processes = []


class StartRequest(BaseModel):
    url: HttpUrl
    permission_confirmed: bool


def check_key(value: str | None):
    if API_KEY and value != API_KEY:
        raise HTTPException(status_code=401, detail="Invalid API key")


def validate_youtube_url(value: str):
    host = (urlparse(value).hostname or "").lower()
    if host not in {"youtube.com", "www.youtube.com", "m.youtube.com", "youtu.be", "www.youtube-nocookie.com"}:
        raise HTTPException(status_code=400, detail="Only YouTube links are accepted.")
    return value


def run_capture(video_url: str, job_id: str):
    global job, processes
    folder = ROOT / job_id
    folder.mkdir(parents=True, exist_ok=True)
    try:
        job.update(status="connecting", message="Connecting to the live stream…")
        # Resolve a single combined stream. This only works for publicly accessible streams
        # that the account/user is authorized to process.
        resolve = subprocess.run(
            ["yt-dlp", "--no-warnings", "--no-playlist", "-f", "best[ext=mp4]/best", "-g", video_url],
            capture_output=True, text=True, timeout=90
        )
        if resolve.returncode != 0 or not resolve.stdout.strip():
            raise RuntimeError((resolve.stderr or "Could not resolve this live stream.")[-700:])
        stream_url = resolve.stdout.strip().splitlines()[0]
        if not stream_url.startswith("https://"):
            raise RuntimeError("The stream URL could not be verified as HTTPS.")
        job.update(status="recording", message="Live connected. Creating a new 60-second clip segment automatically.")
        output = str(folder / "clip_%05d.mp4")
        cmd = [
            "ffmpeg", "-hide_banner", "-loglevel", "error", "-i", stream_url,
            "-map", "0:v:0?", "-map", "0:a:0?", "-c", "copy",
            "-f", "segment", "-segment_time", "60", "-reset_timestamps", "1",
            "-segment_format", "mp4", output
        ]
        proc = subprocess.Popen(cmd, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE, text=True)
        processes = [proc]
        while not stop_event.is_set():
            if proc.poll() is not None:
                err = (proc.stderr.read() if proc.stderr else "")[-700:]
                if proc.returncode not in (0, None):
                    raise RuntimeError(err or "The live stream ended or FFmpeg stopped.")
                break
            clips = []
            for path in sorted(folder.glob("clip_*.mp4")):
                # Do not expose the segment while FFmpeg is still writing it.
                if time.time() - path.stat().st_mtime > 4 and path.stat().st_size > 100_000:
                    clips.append({"name": path.name, "url": f"/api/live/{job_id}/clips/{path.name}", "size": path.stat().st_size})
            job.update(clips=clips, message=f"Live clipping is running. {len(clips)} clip(s) ready.")
            time.sleep(3)
        if stop_event.is_set():
            for p in processes:
                if p.poll() is None:
                    p.terminate()
            job.update(status="stopped", message="Live clipping stopped. You can download the clips already created.")
        elif job["status"] not in {"error", "stopped"}:
            job.update(status="finished", message="The live stream ended.")
    except Exception as exc:
        job.update(status="error", message=f"Could not clip this stream: {str(exc)[:500]}")
    finally:
        for p in processes:
            if p.poll() is None:
                p.terminate()


@app.get("/api/health")
def health():
    return {"ok": True, "service": "AI Clip Studio Live API"}


@app.post("/api/live/start")
def start_live(payload: StartRequest, x_api_key: str | None = Header(default=None)):
    global worker, job
    check_key(x_api_key)
    if not payload.permission_confirmed:
        raise HTTPException(status_code=400, detail="Confirm that you own or have permission to clip this stream.")
    url = validate_youtube_url(str(payload.url))
    with lock:
        if job["status"] in {"connecting", "recording"}:
            raise HTTPException(status_code=409, detail="A live clipping job is already running.")
        stop_event.clear()
        job = {"id": uuid.uuid4().hex[:12], "status": "queued", "message": "Starting live clipping…", "clips": [], "started_at": int(time.time())}
        worker = threading.Thread(target=run_capture, args=(url, job["id"]), daemon=True)
        worker.start()
        return dict(job)


@app.get("/api/live/status")
def live_status(x_api_key: str | None = Header(default=None)):
    check_key(x_api_key)
    return dict(job)


@app.post("/api/live/stop")
def stop_live(x_api_key: str | None = Header(default=None)):
    check_key(x_api_key)
    stop_event.set()
    return {"ok": True, "message": "Stop requested."}


@app.get("/api/live/{job_id}/clips/{filename}")
def download_clip(job_id: str, filename: str, x_api_key: str | None = Header(default=None)):
    check_key(x_api_key)
    if not re.fullmatch(r"clip_\d{5}\.mp4", filename):
        raise HTTPException(status_code=400, detail="Invalid clip name.")
    path = ROOT / job_id / filename
    if not path.is_file():
        raise HTTPException(status_code=404, detail="Clip not found yet.")
    return FileResponse(path, media_type="video/mp4", filename=filename)
