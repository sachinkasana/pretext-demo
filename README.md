# Pretext Demo

Interactive landing page and canvas demo for a text layout engine powered by Pretext.

Repo: `https://github.com/sachinkasana/pretext-demo`

## Stack

- React + Vite
- TypeScript
- Tailwind CSS
- Canvas API
- `@chenglou/pretext`
- Native `FaceDetector` with lazy `face-api.js` fallback

## What It Includes

- Fullscreen hero canvas with live text flowing around the cursor and face
- Editorial dark visual design with gradient orbs and subtle noise
- Side-by-side comparison between traditional flow and Pretext flow
- Interactive playground with toggles for cursor, face detection, multiple obstacles, and layout segments
- PNG frame export and short loop recording from the hero

## Local Development

```bash
npm install
npm run dev
```

Build for production:

```bash
npm run build
```

Preview the production build:

```bash
npm run preview
```

## Face Detection Notes

- The app uses the browser's native `FaceDetector` API when available.
- If native detection is unavailable, it lazy-loads `face-api.js` as a fallback.
- The fallback expects model files in `public/models`.
- Camera features require HTTPS in production.

## Deploy

This project is suitable for static deployment on Vercel.

Recommended flow:

1. Push this repo to GitHub.
2. Import the repo into Vercel.
3. Use the default Vite build settings.
4. Confirm camera permissions and face detection over HTTPS.
