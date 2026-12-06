import os
import re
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
CLIP_SECONDS = min(24, max(20, int(os.getenv("CLIP_SECONDS", "22"))))
app = FastAPI(title="AI Clip Studio Live API", version="0.2.0")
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
    downloader = None
    recorder = None
    log_file = None
    log_path = folder / "capture.log"
    try:
        log_file = open(log_path, "w", encoding="utf-8")
        job.update(status="connecting", message="Connecting to the live stream…")
        # Stream the selected best single-file format through yt-dlp so required
        # request headers are preserved; only process streams the user may use.
        downloader = subprocess.Popen(
            ["yt-dlp", "--verbose", "--no-playlist", "--js-runtimes", "node", "-f", "best", "-o", "-", video_url],
            stdout=subprocess.PIPE, stderr=log_file
        )
        output = str(folder / "clip_%05d.mp4")
        cmd = [
            "ffmpeg", "-hide_banner", "-loglevel", "error", "-i", "pipe:0",
            "-map", "0:v:0?", "-map", "0:a:0?", "-c", "copy",
            "-f", "segment", "-segment_time", str(CLIP_SECONDS), "-reset_timestamps", "1",
            "-segment_format", "mp4", output
        ]
        recorder = subprocess.Popen(cmd, stdin=downloader.stdout, stdout=subprocess.DEVNULL, stderr=log_file)
        downloader.stdout.close()
        processes = [downloader, recorder]
        job.update(status="recording", message=f"Live connected. Creating a new {CLIP_SECONDS}-second clip segment automatically.")
        while not stop_event.is_set():
            if recorder.poll() is not None:
                if recorder.returncode not in (0, None):
                    raise RuntimeError("The stream stopped or could not be processed. Check that it is live and accessible.")
                break
            if downloader.poll() is not None and downloader.returncode not in (0, None):
                raise RuntimeError("The live source ended or YouTube did not allow this stream to be read.")
            clips = []
            for path in sorted(folder.glob("clip_*.mp4")):
                if time.time() - path.stat().st_mtime > 4 and path.stat().st_size > 100_000:
                    clips.append({"name": path.name, "url": f"/api/live/{job_id}/clips/{path.name}", "size": path.stat().st_size})
            job.update(clips=clips, message=f"Live clipping is running. {len(clips)} clip(s) ready.")
            time.sleep(3)
        if stop_event.is_set():
            for proc in (recorder, downloader):
                if proc and proc.poll() is None:
                    proc.terminate()
            job.update(status="stopped", message="Live clipping stopped. You can download the clips already created.")
        elif job["status"] not in {"error", "stopped"}:
            job.update(status="finished", message="The live stream ended.")
    except Exception as exc:
        detail = str(exc)
        try:
            if log_file:
                log_file.flush()
            if log_path.exists():
                diagnostic = log_path.read_text(encoding="utf-8", errors="replace")[-1200:].strip()
                if diagnostic:
                    detail += " | " + diagnostic
        except Exception:
            pass
        job.update(status="error", message=f"Could not clip this stream: {detail[:1500]}")
    finally:
        for proc in (recorder, downloader):
            if proc and proc.poll() is None:
                proc.terminate()
        if log_file:
            log_file.close()


@app.get("/api/health")
def health():
    return {"ok": True, "service": "AI Clip Studio Live API", "clip_seconds": CLIP_SECONDS, "version": app.version}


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
