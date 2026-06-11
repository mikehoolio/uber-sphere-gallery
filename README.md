# ÜBER® — Spherical Work Index

A [phantom.land](https://www.phantom.land/)-style WebGL gallery for [uber.fi](https://www.uber.fi):
project cards wrapped around the inside of a sphere. You stand at the centre, drag to look
around with smooth inertia, and click a card to open a project page.

Built with **Three.js** (vendored, no build step) and **GSAP**.

## Run

Any static server from this directory:

```sh
python3 -m http.server 8741
# open http://localhost:8741
```

(ES modules require http — opening index.html from file:// won't work.)

## How it works

- **Sphere** — each card is a `THREE.SphereGeometry` segment (a true patch of the sphere's
  inner surface, `side: BackSide`), laid out in 7 latitude rows with counts scaled by
  `cos(latitude)` so card sizes stay even. Textures are baked to canvas with rounded
  corners, a unifying dark grade, and an index tag; UVs are flipped horizontally to
  un-mirror the inside view.
- **Motion** — drag/scroll write to *target* yaw/pitch; the camera lerps toward them each
  frame (lenis-style easing) and release velocity keeps feeding the target with decay
  (momentum glide). Fast movement breathes the FOV out a touch. Idle for 4s starts a slow
  auto-drift.
- **Hover** — raycast picks the card, GSAP pulls it toward the camera and brightens it; a
  pill tooltip follows the cursor with the project name.
- **Click transition** — GSAP timeline rotates the camera to centre the card, narrows the
  FOV from 72° to 30° (zoom-in), then hard-cuts to a **production slate** (clapperboard
  with ROLL/SCENE/TAKE, project title, live timecode — takes increment per revisit) before
  revealing the project page; closing reverses the zoom so you land back on the same card.
- **Video cards** — hovering a card swaps its still for a playing video loop (lazy
  `THREE.VideoTexture`, rounded corners via a shared alpha mask). Current clips are
  ffmpeg Ken Burns moves generated from the stills (`assets/video/`), so the hover is
  seamless; swap in real footage 1:1.
- **Camera-language chrome** — running 24fps timecode plus the current focal length
  (full-frame equivalent of the FOV, 25MM resting → ~67MM zoomed into a card), and a red
  `● REC` blink while dragging.
- **Helsinki light** — the room's ambience follows the actual sun over Helsinki (60.17°N):
  computed solar elevation lerps the background from kaamos black to white-night warm grey,
  with a `☀ HEL 22:01 — SUN +2.6°` readout in the footer.
- The frame loop runs on `gsap.ticker` so tweens and physics share one clock.

## Files

- `js/main.js` — scene, sphere layout, input physics, hover, transitions
- `js/data.js` — project list (ÜBER-flavoured placeholder content) + sphere row config
- `css/style.css` — brand chrome, tooltip, loader, detail page, grain/vignette
- `assets/img/` — placeholder images (picsum.photos); swap for real project stills
- `vendor/` — three.js r160 + GSAP 3.12, pinned locally

## Swapping in real content

Edit `js/data.js` (one entry per project) and drop matching `assets/img/p<N>.jpg`
(landscape, ~900×600) plus a hover loop `assets/video/v<N>.mp4` (~4s, muted, 960×640,
h264 — ideally the actual film the still is from). Card count/density lives in `ROWS`
(same file).

To regenerate placeholder Ken Burns loops from stills:

```sh
ffmpeg -loop 1 -i assets/img/p1.jpg \
  -vf "scale=2880:1920,zoompan=z='1+0.0009*on':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=96:s=960x640:fps=24,format=yuv420p" \
  -frames:v 96 -an -c:v libx264 -preset veryfast -crf 26 assets/video/v1.mp4
```
