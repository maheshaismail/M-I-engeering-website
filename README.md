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

## Deploying (Render, Railway, Fly or any Node host)

Netlify cannot run this app (it needs a long-running Node server, SQLite and file uploads).
Use a Node host. On Render, create a **Blueprint** from this repo; `render.yaml` sets everything up.

Required environment variables:

| Variable | Purpose |
| --- | --- |
| `ADMIN_USER` / `ADMIN_PASS` | Login for `/admin`. **Set a strong `ADMIN_PASS`** (the default is `changeme`). |
| `DB_PATH` | SQLite file location, on a persistent disk (e.g. `/var/data/site.db`). |
| `UPLOAD_DIR` | Uploaded CVs and tender documents, on the same disk (e.g. `/var/data/uploads`). |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS` | Optional email notifications. Without them submissions are still saved and visible in `/admin`. |

The home page video (`public/images/20260715_182958.mp4`) is gitignored; upload it to the server separately.

### Keeping a free Render instance awake
Free web services sleep after about 15 minutes without traffic and take around a minute to wake. Create a free monitor at uptimerobot.com (HTTP, every 5 minutes) pointing at `https://YOUR-SITE.onrender.com/healthz` to keep it warm. Upgrading to the Starter plan removes sleeping entirely.

## Admin: editing site content
Sign in at `/admin`. Besides submissions, the admin can edit contact details (phone, WhatsApp, email, address), key page text (home intro, About story, vision, mission, footer), services, team members (with photos) and projects (with photo galleries). Content is stored in the SQLite database and uploaded photos in `UPLOAD_DIR/media`, so both need the persistent disk on Render. Original content is seeded on first run.

## SEO and AI search
Every page has a unique title, description, canonical URL and social preview image. The site publishes schema.org JSON-LD (GeneralContractor, WebSite, FAQPage, BreadcrumbList), `/sitemap.xml`, `/robots.txt` (search and AI crawlers allowed, `/admin` blocked) and `/llms.txt`, all generated from the admin content. Set `SITE_URL` to the live domain, then submit `/sitemap.xml` in Google Search Console and Bing Webmaster Tools.
