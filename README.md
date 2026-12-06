# AI Clip Studio — browser MVP

A mobile-friendly browser video editor with a separate optional live-processing API.

## Existing browser editor
- Local video upload, manual trim, vertical preview, text overlay and WebM export.
- GitHub Pages hosts only the static frontend.

## Live clipping backend (experimental)
The `backend/` service can connect to a public YouTube live stream that the user owns or is explicitly authorized to process. It creates sequential 60-second MP4 segments using yt-dlp and FFmpeg. This first backend version does **not** use an AI model to rank highlights; it automatically segments the stream. YouTube availability, stream formats, account restrictions, and platform terms can prevent capture. Do not use it to copy content without permission.

### Deploy the backend
1. Open the [Render Dashboard](https://dashboard.render.com/) and choose **New → Blueprint**. Select this GitHub repository and deploy the blueprint. The service is configured for Singapore.
2. Choose the repository and use the included `render.yaml` / Dockerfile configuration.
3. Set a long random value for `APP_API_KEY` in the service environment.
4. Deploy and wait for the service health check to pass at `https://YOUR-SERVICE.onrender.com/api/health`.
5. In AI Clip Studio, paste the backend URL and API key when prompted by the Live Clipper.

Free hosting is best-effort: free instances may sleep, have limited CPU/RAM, and temporary files may be lost when the service restarts. A live capture may stop if the host sleeps or restarts. For reliable long streams, a continuously running paid server or your own computer is needed.

### Local backend test
Install FFmpeg, then:
```bash
cd backend
pip install -r requirements.txt
uvicorn main:app --reload --port 8000
```

The API key is optional locally; set `APP_API_KEY` in the environment for protected access.
