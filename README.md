# AI Clip Studio — browser MVP

A mobile-friendly, browser-based video clipping workspace.

## Current features
- Local video file selection (no server upload)
- Manual start/end clip selection
- Video preview and vertical 9:16 center-crop preview
- Editable Bangla/English text overlay
- Local WebM export using the browser MediaRecorder API
- Responsive layout for mobile and desktop
- Progressive Web App (PWA) manifest, install prompt and offline app-shell cache

## Install and offline notes
- Open the site in a supported browser and use **Install app** or **Add to Home screen**.
- The app shell (HTML, CSS, JavaScript, manifest and icon) is cached for repeat/offline opening after the first successful load.
- Video files are not cached by the service worker; select a local video again when needed.
- Export support varies by mobile browser. Keep the app open during export.

## Not included yet
- AI highlight detection
- Automatic speech recognition / timed subtitles
- Face tracking and smart reframing
- Direct YouTube URL downloading/import
- MP4 encoding, cloud processing, Android APK, or social publishing

YouTube links cannot be fetched directly from a static browser app reliably because of platform restrictions and CORS. A future backend should use a lawful, permission-based import workflow and never expose API keys in client-side code.

## Run / publish
This is a static site. Enable GitHub Pages from **Settings → Pages → Deploy from a branch → main → /(root)**.

For local testing, serve the folder with a static web server. Service workers require HTTPS (GitHub Pages qualifies) or localhost.


## YouTube Live Clipper UI groundwork
- Added a YouTube Live link field, URL-format check, permission confirmation, and clear status messaging.
- This is UI groundwork only. It does not ingest YouTube streams, detect highlights, or export live clips.
- A separate authorized stream-ingest and video-processing backend is still required.
