---
name: hebrew-video-ads
description: Make Hebrew (RTL) short-form ad videos and ad graphics for Meta/TikTok/WhatsApp — kinetic-text promos rendered from HTML+GSAP, captions/banners burned onto real footage, branded end cards, 9:16 / 4:5 / 1:1 exports. Use when asked to create or edit a video ad, reel, story, or ad image with Hebrew text, or to add titles, price cards or end cards to existing footage.
---

# Hebrew video & ad-graphics pipeline

Everything here is local and open-source: Chromium + Playwright (preinstalled), GSAP 3.15.1 (vendored), ffmpeg, Pillow with RAQM, Heebo (OFL) fonts merged Hebrew+Latin.

## Hard rules (learned the hard way)
- **Real footage beats generated footage.** Never present AI/stock imagery as the client's own work. Illustrations are fine when they read as illustrations.
- **Hebrew text:** only the fonts in `fonts/` (Hebrew+Latin merged — digits, ₪, ?, · render; single-script Heebo files show boxes). Pillow: `ImageFont.truetype(path, size, layout_engine=ImageFont.Layout.RAQM)` and `direction='rtl'`. In HTML: `dir="rtl"`; wrap numbers/prices in `direction:ltr`.
- **₪** renders oddly at display sizes in Heebo 900 — set it ~55% of the number size as a separate element.
- **Prices in ads:** consumer prices must be the final price paid (VAT included) under Israeli consumer law; never invent "instead of / במקום" reference prices or % discounts unless that price was really charged recently.
- **Placement-safe zones (9:16):** keep text out of the top ~220px and bottom ~340px for Reels/Stories UI; top banners at y≈150 work on footage without covering faces.
- Always check frames before delivering: extract 4 stills with ffmpeg and look at them.

## Tools
### 1. Kinetic promo from HTML (motion graphics)
`templates/promo-9x16.html` — edit text/colors, keep `window.tl` a **paused** GSAP timeline. Render deterministically:
```
node scripts/render_html_video.mjs templates/promo-9x16.html out.mp4 [--w 1080 --h 1920 --fps 30 --audio music.mp3]
```
Frame-by-frame seek → JPEG → ffmpeg (no dropped frames). Measured ≈ 60 ms per frame at 1080×1920 (a 5.4 s clip renders in ~10 s). Never return the GSAP timeline from `page.evaluate` (circular object — hangs).

### 2. Banners + end card on real footage
`scripts/footage_edit.py <clips_dir>` (run from the folder that holds `wall-price-story.png`, the end-card still) — timed top banners (Pillow PNGs overlaid with `enable='between(t,a,b)'`) and an appended still end card with silent audio. See the `EDITS` dict pattern; source clips must be 1080×1920.

### 3. Static ad graphics
Use Pillow (RAQM) or an HTML page screenshotted with Playwright at the exact size (1080×1350 feed, 1080×1920 story, 1080×1080 square). For art-directed posters, also load the `canvas-design` skill.

## Export specs (Meta/TikTok)
H.264 yuv420p, `-movflags +faststart`, AAC 128k 44.1kHz stereo, CRF 19–20. 9:16 1080×1920 for Reels/Stories/TikTok; 4:5 1080×1350 for feed. Keep hooks in the first 1–2 s, total 10–20 s, CTA in the last 2–3 s.

## Upload to Meta
The repo is public, so commit the file and pass a commit-pinned `raw.githubusercontent.com/<owner>/<repo>/<sha>/<path>` URL to `upload_ad_video` / `upload_ad_image`; poll `get_ad_video` until `video_status=ready` before building creatives.
