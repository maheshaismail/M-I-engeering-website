# M & I Dynamic Engineering Ltd — Website

This project scaffolds a mobile-responsive corporate website and a small Express backend to receive inquiries, tenders and job applications.

Quick start:

1. Copy `.env.example` to `.env` and fill SMTP/admin settings.
2. Install dependencies:

```bash
npm install
```

3. Start the app:

```bash
npm run dev
```

The live site opens at `http://localhost:3000`. The VS Code launch configuration is set to this same port.

For an offline frontend review, double-click `index.html` or `offline.html`. The root `index.html` is a portable launcher that opens the standalone preview with local CSS and local artwork; it does not need Node, npm, internet access or email/database configuration. Live forms and uploads are available only through the running server.

Endpoints:
- POST `/api/inquiry` — receives inquiry form (JSON)
- POST `/api/tender` — receives tender form (multipart, field `documents`)
- POST `/api/careers` — receives application (multipart, field `cv`)

Files are stored in `uploads/` and data in `data/site.db` (SQLite).

Replace the local artwork under `public/images` with supplied company photos, logo and certificates when available.

## 3D scene (redesign)

The animated 3D construction scene lives in `src/scene.js` (three.js) and is bundled to `public/js/scene.js`
because the site's Content-Security-Policy only allows scripts from `'self'`.
After editing `src/scene.js`, rebuild with:

```
npm install
npm run build:3d
```

Fonts (Inter, Space Grotesk) are self-hosted in `public/fonts/`.
