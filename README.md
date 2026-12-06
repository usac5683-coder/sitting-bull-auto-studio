# AI Clip Studio — browser MVP

A mobile-friendly, browser-based video clipping workspace.

## Current features
- Local video file selection (no server upload)
- Manual start/end clip selection
- Video preview and vertical 9:16 center-crop preview
- Editable Bangla/English text overlay
- Local WebM export using the browser MediaRecorder API
- Responsive layout for mobile and desktop

## Not included yet
- AI highlight detection
- Automatic speech recognition / timed subtitles
- Face tracking and smart reframing
- Direct YouTube URL downloading/import
- MP4 encoding, cloud processing, Android APK, or social publishing

YouTube links cannot be fetched directly from a static browser app reliably because of platform restrictions and CORS. A future backend should use a lawful, permission-based import workflow and never expose API keys in client-side code.

## Run / publish
This is a static site. Enable GitHub Pages from **Settings → Pages → Deploy from a branch → main (or feature branch) → /(root)**.

For local testing, open `index.html` in a modern browser or serve the folder with any static web server. WebM recording and audio capture support vary by browser/device; Chrome desktop is recommended for export.
