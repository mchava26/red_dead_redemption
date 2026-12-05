# Red Dead Redemption II — Interactive WebAR Poster Experience

A zero-build, static-hosting-ready WebAR poster experience built with **A-Frame 1.5.0** and **MindAR Image Tracking 1.2.5** (100% free, no paid APIs, ready for GitHub Pages or Netlify).

Point your phone camera at an RDR2 poster — or explore immediately in **3D Poster Preview Mode** on desktop/mobile — to interact with three stacked vertical 3D scenes aligned dynamically to your poster's exact aspect ratio:

| Poster Band | Position | 3D Scene | Interactive Trigger | Video Slot |
| :--- | :--- | :--- | :--- | :--- |
| **Tier I (Top 1/3)** | `y = +H/3` | 3D Saloon Bar Counter, Shelf & Bottles | Tap the glowing center Whiskey Bottle | `/assets/videos/bar_scene.mp4` |
| **Tier II (Middle 1/3)** | `y = 0` | 3D Frontier Single-Action Revolver | Tap the spinning 3D Revolver | `/assets/videos/gunfight.mp4` |
| **Tier III (Bottom 1/3)** | `y = -H/3` | 3D Wolf & Deer Honor Diorama | Tap the Wolf & Deer scene | `/assets/videos/arthur_ending.mp4` |

---

## Project Structure

```text
arproject/
├── index.html                          # A-Frame + MindAR scene, HUD, cinema video overlay
├── styles.css                          # Western crimson & aged-gold responsive UI styling
├── app.js                              # Procedural 3D tiers, dynamic aspect layout, raycasting, video/tracking state
├── README.md                           # Setup, target compilation & HTTPS mobile testing guide
├── assets/
│   ├── config.json                     # Paths & optional custom .glb model slots
│   ├── poster.jpg                      # Drop your RDR2 poster here (includes a 1000×1500 placeholder)
│   ├── targets.mind                    # Drop your compiled MindAR image target here (see below)
│   ├── videos/
│   │   ├── bar_scene.mp4               # Tier I: RDR2 saloon bar clip
│   │   ├── gunfight.mp4                # Tier II: RDR2 gunfight clip
│   │   ├── arthur_ending.mp4           # Tier III: Arthur ending clip
│   │   └── README.txt
│   └── models/                         # Optional custom .glb models (rich procedural 3D loads by default)
│       └── README.txt
└── scripts/
    ├── generate_placeholder_poster.py  # Regenerates the sample 2:3 Western placeholder poster
    └── inspect_poster.py               # Prints dimensions, aspect ratio & 3-tier coordinates of assets/poster.jpg
```

---

## 1. Dropping In Your Own Poster & Videos

1. **Poster Image**: Replace `assets/poster.jpg` with your actual RDR2 poster (JPG or PNG saved as `poster.jpg`).
   - At runtime, `app.js` reads `naturalHeight / naturalWidth` from `assets/poster.jpg`, maps the poster width to `1.0` unit and height to `H`, and automatically places the 3 tiers at `+H/3`, `0`, and `-H/3` with proportional scaling so they **never overlap** on any vertical poster aspect ratio.
   - Optional: verify your poster's measurements locally with:
     ```bash
     python scripts/inspect_poster.py
     ```
2. **Videos**: Place your three MP4 clips in `assets/videos/`:
   - `assets/videos/bar_scene.mp4`
   - `assets/videos/gunfight.mp4`
   - `assets/videos/arthur_ending.mp4`
   - **Mobile Tip**: Encode videos as **H.264 (AVC) + AAC** (`-movflags +faststart`) at 720p/1080p for instant playback on iOS Safari and Android Chrome.
   - Until you drop in your `.mp4` files, tapping any tier plays a built-in animated Western Canvas preview loop so you can test the entire UX right away.
3. **Optional Custom `.glb` Models**: All 3 tiers render detailed procedural Three.js 3D models out of the box. If you want to swap in custom `.glb` assets, drop them into `assets/models/` and set their paths in `assets/config.json` under `"customModels"`.

---

## 2. Generating `assets/targets.mind` (Free MindAR Compiler)

MindAR requires a compiled `.mind` feature file generated from your exact `assets/poster.jpg`:

1. Open the free browser-based **MindAR Image Target Compiler**:
   <https://hiukim.github.io/mind-ar-js-doc/tools/compile>
2. Drag and drop your `assets/poster.jpg` onto the page.
3. Click **Start** — the compiler runs locally in your browser and previews the detected feature keypoints.
4. Click **Download compiled** to download `targets.mind`.
5. Move `targets.mind` into `assets/targets.mind`.

> **Tracking quality tip**: Use a sharp, high-contrast poster image (at least `800px` wide) without large solid blank borders. Avoid glossy glass glare when pointing your phone at a framed print.

---

## 3. Running Locally (Desktop & Preview Mode)

Start any static HTTP server from the project root:

```bash
# Python 3 (built-in)
python -m http.server 8080

# OR Node.js (npx)
npx serve -l 8080
```

Open **http://localhost:8080** in your browser:
- Click **Open 3D Poster Preview (No Camera)** (or visit `http://localhost:8080/?mode=preview`) to orbit the 3D poster, tap the Bottle, Revolver, and Wolf & Deer directly on the 3D canvas, and test the **Simulate Target Lost / Found** button.

---

## 4. Testing Live AR on a Phone (HTTPS Required)

Mobile browsers (**iOS Safari** and **Android Chrome**) strictly require **HTTPS** to access the device camera via `getUserMedia`. You have two easy ways to test on your phone:

### Option A — Instant HTTPS Tunnel (Fastest for Local Dev)
While your local server is running on port `8080`, open a second terminal and start a free HTTPS tunnel:

```bash
# Cloudflare Quick Tunnel (no account required)
cloudflared tunnel --url http://localhost:8080

# OR ngrok
ngrok http 8080
```

Open the generated `https://...` URL on your phone, tap **Launch Live AR Camera**, allow camera permission, and point your phone at the printed (or full-screen monitor) poster.

### Option B — Free Static Deployment (GitHub Pages / Netlify)
Because every path in this project is relative (`./assets/...`) with zero build steps:
- **Netlify Drop**: Drag the entire `arproject/` folder onto <https://app.netlify.com/drop> for an instant HTTPS URL.
- **GitHub Pages**: Push this folder to a GitHub repo, go to **Settings → Pages**, and deploy from the `main` branch root (`/`).

---

## Key Interactive Features

- **Tap Detection**: Works via 3D screen raycasting (mouse click & mobile touch with drag filtering).
- **Audio & Video Isolation**: Tapping any scene unmutes audio on user gesture, pauses & resets any other playing clip so audio never overlaps, and includes a **✕ Back to Poster** button.
- **MindAR Tracking Sync**: Automatically pauses active video playback when `targetLost` fires and cleanly resumes (or prompts to resume) when `targetFound` fires.
