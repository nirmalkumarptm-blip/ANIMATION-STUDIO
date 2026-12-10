
ANIMATION STUDIO V2 — SCENE-BY-SCENE AI VIDEO

FILES
- index.html: New interface
- style.css: Cinematic theme
- script.js: Story planning, per-scene generation, preview and clip links
- worker.js: Cloudflare Worker API proxy

SETUP

1. Create a Cloudflare Worker.

2. Paste the complete worker.js source into the Worker editor and deploy.

3. In Worker Settings > Variables and Secrets, add these as encrypted secrets:

   GEMINI_API_KEY = Your Google AI Studio / Gemini API key

   FAL_KEY = Your fal.ai API key

4. Optional Worker variables:

   GEMINI_MODEL = Gemini model ID

   FAL_MODEL = fal-ai/kling-video/v3/standard/text-to-video

5. Copy the deployed Worker URL.

6. Open script.js and replace:

   PASTE_YOUR_CLOUDFLARE_WORKER_URL_HERE

   with your actual Worker URL.

7. Upload index.html, style.css and script.js to your GitHub Pages repository.

8. Worker.js is deployed separately to Cloudflare.

HOW IT WORKS

- Gemini creates a scene plan.
- Each scene is generated separately.
- Each generated clip appears in the preview.
- Each clip gets its own download link.
- You combine clips and add music yourself.

IMPORTANT

- Video generation consumes paid fal.ai credits.
- Scene planning may also be subject to Gemini account limits or pricing.
- Check provider pricing before generating.
- Text prompts alone cannot guarantee identical faces and costumes in every scene.
- This version does not automatically join clips or add music.
