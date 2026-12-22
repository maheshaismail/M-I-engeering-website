'use strict';
/* Editable site content: settings, services, team and projects.
   Stored in SQLite, seeded from the original site text on first run. */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const express = require('express');
const multer = require('multer');
let sharp = null;
try { sharp = require('sharp'); } catch (e) { sharp = null; }

const DEFAULTS = {
  phone: '+255 794 020 353',
  whatsapp: '255794020353',
  instagram: 'https://www.instagram.com/jengabymi',
  email: 'info@jengabymi.com',
  address: 'Hugo House, Plot No. 22, Kinondoni, Dar es Salaam, Tanzania',
  hero_lede: 'M & I Dynamic Engineering Ltd serves public and private sector clients across Tanzania, with skilled teams, modern equipment and sound project management.',
  about_title: 'Built on trust, delivered with discipline.',
  about_text: 'M & I Dynamic Engineering Ltd is a Tanzania-based civil and building construction company registered as a Class VI Civil and Building Contractor by the Contractors Registration Board (CRB). We deliver projects for public and private sector clients with a focus on safety, quality and timely delivery.',
  vision: 'To be a leading construction partner in Tanzania, recognised for quality and trust.',
  mission: 'Deliver high-quality civil and building projects through skilled teams, modern equipment and sound management practices.',
  footer_blurb: 'Registered Class VI Civil & Building Contractor (CRB), serving public and private sector clients across Tanzania.',
  other_projects: 'Serengeti Breweries',
  hero_title: "Building Tanzania's Industry, Healthcare and Homes.",
  hero_tagline: 'Engineering Trust, Delivering Excellence',
  stat1_num: 'VI', stat1_label: 'CRB contractor class',
  stat2_num: '8', stat2_label: 'Project references, 2025-2026',
  stat3_num: '3', stat3_label: 'Service divisions',
  stat4_num: '7', stat4_label: 'Machine types in our fleet',
  credentials: 'CRB registration | Class VI Civil Works Contractor and Building Contractor, registered with the Contractors Registration Board\nCompany incorporation | Incorporated limited company registered with BRELA\nBusiness licence | Civil contractor (Class VI), licensed by Kinondoni Municipal Council\nTax registration | Registered with the Tanzania Revenue Authority for TIN and VAT'
};

const SERVICE_SEED = [
  ['Civil Works', 'civil', 'Infrastructure built to last, from the first earthworks to the final surface.', 'Roads and highways\nDrainage systems\nBridges and culverts\nWater supply and sanitation\nEarthworks and site preparation'],
  ['Building Works', 'building', 'Residential, commercial and institutional buildings, finished with care.', 'Residential, commercial and institutional buildings\nRenovation and remodeling\nFinishing and interior works\nTerrazzo flooring works'],
  ['Industrial Projects', 'industry', 'Factories, warehouses and the heavy structures that keep industry running.', 'Factory and warehouse construction\nStructural steelworks\nIndustrial facilities and utilities\nConcrete works for heavy machinery installations']
];
const TEAM_SEED = [
  ['Mathew Komba', 'Managing Director'], ['Innocent Kanuya', 'Technical Manager'], ['Stephano Makungu', 'Civil & Project Engineer'],
  ['Doricas Paul', 'Accountant'], ['Owen Mwinuka', 'Quantity Surveyor']
];
const seedImgs = (slug, n) => Array.from({ length: n }, (_, i) => '/images/projects/' + slug + '-' + (i + 1) + '.jpg');
const PROJECT_SEED = [
  { slug: 'mara-nile-ethanol-plant-expansion', name: 'Mara Nile ethanol plant expansion', client: 'Mara Nile Group Limited', place: 'Kibaha, Tanzania', tag: 'Industrial', year: '2025-2026',
    summary: 'Construction works for the proposed expansion of an ethanol plant at Kibaha, covering the main process buildings, utilities, storage and effluent treatment.',
    scope: ['Fermentation building', 'Distillation building', 'Evaporation building', 'Water treatment plant (WTP) and CPU', 'Powerhouse and boiler', 'Milling section and grain storage silos', 'Effluent treatment plant (ETP)'], images: seedImgs('mara-nile-ethanol-plant-expansion', 5) },
  { slug: 'tanzmoro-ethanol-factory', name: 'Tanzmoro ethanol factory', client: 'Tanzmoro Distillery Company Limited', place: 'Morogoro, Tanzania', tag: 'Civil', year: '2025-2026',
    summary: 'Civil foundations for a new ethanol factory in Morogoro, including warehouses, silos and the evaporation, fermentation and distillation sections.',
    scope: ['Warehouse foundations', 'Silo foundations', 'Evaporation section', 'Fermentation section', 'Distillation section'], images: seedImgs('tanzmoro-ethanol-factory', 8) },
  { slug: 'hillfarm-effluent-treatment-plant', name: 'Hillfarm effluent treatment plant', client: 'Hillfarm Group Limited', place: 'Bagamoyo, Tanzania', tag: 'Industrial', year: '2025-2026',
    summary: 'Construction of a modern effluent treatment plant (ETP) to manage and treat wastewater from poultry processing operations and to meet compliance requirements.',
    scope: ['Aeration basins', 'Disinfection basins', 'Selectors', 'Pump pit', 'Control room'], images: seedImgs('hillfarm-effluent-treatment-plant', 3) },
  { slug: 'ampala-regency-medical-centre', legacy: 'Ampala Regency Medical Centre', name: 'Ampala Regency Medical Centre', client: 'Ampala Regency Medical Centre', place: 'Dar es Salaam, Tanzania', tag: 'Medical centre', year: '2025-2026',
    summary: 'Construction and renovation of a cath lab room, with a steel structure to support heavy machinery, a lead door and lead glass window, painting and an epoxy floor.',
    scope: ['Steel structure for heavy machinery', 'Lead door and lead glass window', 'Wall painting', 'Epoxy floor application'], images: [1, 2, 3, 4, 5, 6, 7].map(n => '/images/ampala-epoxy-' + n + '.jpg') },
  { slug: 'gsm-beverage-plant-drainage', name: 'GSM Beverage Plant drainage', client: 'GSM Group Company Limited', place: 'Kigamboni, Dar es Salaam', tag: 'Industrial', year: '2025-2026',
    summary: 'Installation of a new industrial-grade drainage system for the soda and water production lines at the GSM beverage plant in Kigamboni.',
    scope: ['PVC drainage pipes', 'Stainless steel drains', 'Floor traps and gratings', 'Floor concrete works'], images: seedImgs('gsm-beverage-plant-drainage', 2) },
  { slug: 'mara-nile-raft-foundations', name: 'Mara Nile RCC raft foundations', client: 'Mara Nile Group Limited', place: 'Kibaha, Tanzania', tag: 'Structural', year: '2025-2026',
    summary: 'Reinforced concrete raft foundations to support bolted-type aeration tanks and upflow anaerobic sludge blanket (UASB) reactor tanks.',
    scope: ['Site preparation', 'Earthworks', 'Concrete works', 'Reinforcement', 'Quality and safety controls'], images: seedImgs('mara-nile-raft-foundations', 8) },
  { slug: 'dawasa-drainage-and-stone-pitching', name: 'Perimeter walls, drainage and stone pitching', client: 'Shanxi Construction Engineering Cooperation and Mineral Company Limited', place: 'Sinza, Kombo and Kinyerezi, Dar es Salaam', tag: 'Civil', year: '2025-2026',
    summary: 'Perimeter walls, water drainage and stone-pitching reinforcement for simplified sewer systems and small wastewater treatment plants at the Sinza, Kombo and Kinyerezi sites. Delivered as a subcontract under the main client, the Dar es Salaam Water Supply and Sanitation Authority (DAWASA).',
    scope: ['Perimeter walls', 'Water drainage', 'Stone pitching reinforcement'], images: seedImgs('dawasa-drainage-and-stone-pitching', 3) },
  { slug: 'residential-house-dar-es-salaam', name: 'Residential house finishing and landscaping', client: '', place: 'Dar es Salaam, Tanzania', tag: 'Building', year: '2025-2026',
    summary: 'Decorative polished terrazzo flooring in outdoor areas, external and internal painting, and comprehensive landscaping for beautification and functionality.',
    scope: ['Polished terrazzo flooring (outdoor areas)', 'External and internal painting', 'Landscaping'], images: seedImgs('residential-house-dar-es-salaam', 2) }
];
const LEGACY_COLLAGES = ['/images/gsm-group.jpg', '/images/mara-nile-kibaha.jpg', '/images/mara-nile-industrial.jpg', '/images/residential-dar.jpg', '/images/tanzimoro.jpg'];
const slugify = (t) => String(t || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'project';

module.exports = function createContent({ db, uploadDir }) {
  const mediaDir = path.join(uploadDir, 'media');
  fs.mkdirSync(mediaDir, { recursive: true });

  [
    `CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)`,
    `CREATE TABLE IF NOT EXISTS services (id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL, icon TEXT NOT NULL DEFAULT 'building', summary TEXT NOT NULL DEFAULT '', items TEXT NOT NULL DEFAULT '', sort_order INTEGER NOT NULL DEFAULT 0)`,
    `CREATE TABLE IF NOT EXISTS team (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, role TEXT NOT NULL DEFAULT '', photo TEXT NOT NULL DEFAULT '', sort_order INTEGER NOT NULL DEFAULT 0)`,
    `CREATE TABLE IF NOT EXISTS projects (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, place TEXT NOT NULL DEFAULT '', tag TEXT NOT NULL DEFAULT '', sort_order INTEGER NOT NULL DEFAULT 0)`,
    `CREATE TABLE IF NOT EXISTS project_images (id INTEGER PRIMARY KEY AUTOINCREMENT, project_id INTEGER NOT NULL, src TEXT NOT NULL, alt TEXT NOT NULL DEFAULT '', sort_order INTEGER NOT NULL DEFAULT 0)`
  ].forEach(sql => db.prepare(sql).run());
  const have = db.prepare('PRAGMA table_info(projects)').all().map(c => c.name);
  ['slug', 'client', 'year', 'scope', 'summary'].forEach(c => {
    if (!have.includes(c)) db.prepare('ALTER TABLE projects ADD COLUMN ' + c + " TEXT NOT NULL DEFAULT ''").run();
  });

  /* ---------- seed ---------- */
  const seedSetting = db.prepare('INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)');
  Object.entries(DEFAULTS).forEach(([k, v]) => seedSetting.run(k, v));
  // Move sites that still hold a previous office number over to the current one.
  db.prepare("UPDATE settings SET value = ? WHERE key = 'phone' AND value IN ('+255 696 487 750', '+255 692 491 993')").run(DEFAULTS.phone);
  db.prepare("UPDATE settings SET value = ? WHERE key = 'email' AND value = ?").run(DEFAULTS.email, 'midynamicengineeringltd@gmail.com');
  db.prepare("UPDATE settings SET value = ? WHERE key = 'whatsapp' AND value IN ('255696487750', '255692491993')").run(DEFAULTS.whatsapp);
  const count = (t) => db.prepare(`SELECT COUNT(*) AS n FROM ${t}`).get().n;
  if (!count('services')) {
    const ins = db.prepare('INSERT INTO services (title, icon, summary, items, sort_order) VALUES (?,?,?,?,?)');
    SERVICE_SEED.forEach((s, i) => ins.run(s[0], s[1], s[2], s[3], i + 1));
  }
  if (!count('team')) {
    const ins = db.prepare('INSERT INTO team (name, role, sort_order) VALUES (?,?,?)');
    TEAM_SEED.forEach((p, i) => ins.run(p[0], p[1], i + 1));
  }
  // One-time project refresh: swap the old collage cards for the detailed project records.
  if (!db.prepare("SELECT value FROM settings WHERE key = 'projects_seeded_v2'").get()) {
    const delImgs = db.prepare('DELETE FROM project_images WHERE project_id = ?');
    const delProj = db.prepare('DELETE FROM projects WHERE id = ?');
    db.prepare("SELECT id FROM projects WHERE slug = ''").all().forEach(r => {
      const im = db.prepare('SELECT src FROM project_images WHERE project_id = ?').all(r.id);
      if (im.length === 1 && LEGACY_COLLAGES.includes(im[0].src)) { delImgs.run(r.id); delProj.run(r.id); }
    });
    const insP = db.prepare('INSERT INTO projects (name, place, tag, sort_order, slug, client, year, scope, summary) VALUES (?,?,?,?,?,?,?,?,?)');
    const insI = db.prepare('INSERT INTO project_images (project_id, src, alt, sort_order) VALUES (?,?,?,?)');
    PROJECT_SEED.forEach((p, i) => {
      const scope = p.scope.join('\n');
      const old = p.legacy && db.prepare("SELECT id FROM projects WHERE slug = '' AND name = ?").get(p.legacy);
      if (old) {
        db.prepare('UPDATE projects SET name=?, place=?, tag=?, sort_order=?, slug=?, client=?, year=?, scope=?, summary=? WHERE id=?')
          .run(p.name, p.place, p.tag, i + 1, p.slug, p.client, p.year, scope, p.summary, old.id);
      } else if (!db.prepare('SELECT id FROM projects WHERE slug = ?').get(p.slug)) {
        const id = insP.run(p.name, p.place, p.tag, i + 1, p.slug, p.client, p.year, scope, p.summary).lastInsertRowid;
        p.images.forEach((src, j) => insI.run(id, src, p.name + ', photo ' + (j + 1), j + 1));
      }
    });
    db.prepare("INSERT OR REPLACE INTO settings (key, value) VALUES ('projects_seeded_v2', '1')").run();
    db.prepare("UPDATE settings SET value = 'Serengeti Breweries' WHERE key = 'other_projects' AND value = 'Hill Farm, Bagamoyo\nSerengeti Breweries'").run();
  }
  // Give every project a stable web address.
  const taken = new Set(db.prepare("SELECT slug FROM projects WHERE slug != ''").all().map(r => r.slug));
  db.prepare("SELECT id, name FROM projects WHERE slug = ''").all().forEach(r => {
    const base = slugify(r.name); let slug = base, n = 2;
    while (taken.has(slug)) slug = base + '-' + n++;
    taken.add(slug); db.prepare('UPDATE projects SET slug = ? WHERE id = ?').run(slug, r.id);
  });

  /* ---------- reads ---------- */
  let cache = null;
  function settings() {
    if (cache) return cache;
    const s = {};
    db.prepare('SELECT key, value FROM settings').all().forEach(r => { s[r.key] = r.value; });
    Object.keys(DEFAULTS).forEach(k => { if (s[k] === undefined || (k !== 'instagram' && k !== 'credentials' && !s[k])) s[k] = DEFAULTS[k]; });
    let digits = String(s.phone).replace(/[^\d+]/g, '');
    if (digits.startsWith('0')) digits = '+255' + digits.slice(1);
    else if (!digits.startsWith('+')) digits = '+' + digits;
    s.phoneTel = digits;
    s.whatsappDigits = String(s.whatsapp).replace(/\D/g, '');
    s.otherProjectsList = String(s.other_projects || '').split(/\r?\n/).map(x => x.trim()).filter(Boolean);
    s.stats = [1, 2, 3, 4].map(n => ({ num: s['stat' + n + '_num'], label: s['stat' + n + '_label'] })).filter(x => x.num && x.label);
    s.credentialsList = String(s.credentials || '').split(/\r?\n/).map(l => l.split('|')).map(a => ({ title: (a[0] || '').trim(), detail: a.slice(1).join('|').trim() })).filter(c => c.title);
    s.heroWords = String(s.hero_title).trim().split(/\s+/);
    cache = s;
    return s;
  }
  const services = () => db.prepare('SELECT * FROM services ORDER BY sort_order, id').all()
    .map(s => ({ ...s, list: s.items.split(/\r?\n/).map(x => x.trim()).filter(Boolean) }));
  const team = () => db.prepare('SELECT * FROM team ORDER BY sort_order, id').all()
    .map(p => ({ ...p, initials: p.name.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0].toUpperCase()).join('') }));
  function projects() {
    const imgs = db.prepare('SELECT * FROM project_images ORDER BY sort_order, id').all();
    return db.prepare('SELECT * FROM projects ORDER BY sort_order, id').all()
      .map(p => ({ ...p, url: '/projects/' + p.slug, list: String(p.scope || '').split(/\r?\n/).map(x => x.trim()).filter(Boolean), images: imgs.filter(i => i.project_id === p.id) }));
  }
  const projectBySlug = (slug) => projects().find(p => p.slug === slug);
  const projectNames = () => [...new Set(projects().map(p => p.name))];

  /* ---------- images ---------- */
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 15 * 1024 * 1024, files: 12 },
    fileFilter: (req, file, cb) => cb(null, /^image\/(jpeg|png|webp)$/.test(file.mimetype))
  });
  async function saveImage(file, maxSide) {
    const name = Date.now().toString(36) + '-' + crypto.randomBytes(5).toString('hex');
    if (sharp) {
      const out = name + '.jpg';
      await sharp(file.buffer).rotate().resize(maxSide, maxSide, { fit: 'inside', withoutEnlargement: true })
        .flatten({ background: '#ffffff' }).jpeg({ quality: 78, progressive: true }).toFile(path.join(mediaDir, out));
      return '/media/' + out;
    }
    const ext = file.mimetype === 'image/png' ? '.png' : file.mimetype === 'image/webp' ? '.webp' : '.jpg';
    fs.writeFileSync(path.join(mediaDir, name + ext), file.buffer);
    return '/media/' + name + ext;
  }
  function removeMedia(src) {
    if (!src || !src.startsWith('/media/')) return;
    const f = path.join(mediaDir, path.basename(src));
    if (f.startsWith(mediaDir + path.sep)) fs.rmSync(f, { force: true });
  }

  /* ---------- admin router (mounted behind basic auth) ---------- */
  const router = express.Router();
  const flash = (res, where, msg) => res.redirect(where + '?saved=' + encodeURIComponent(msg));
  const str = (v, max) => String(v == null ? '' : v).trim().slice(0, max);
  const int = (v, d) => { const n = parseInt(v, 10); return Number.isInteger(n) ? n : d; };
  const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
  const view = (res, name, data) => res.render(name, { saved: str(res.req.query.saved, 120), ...data });

  // Reject cross-site form posts (admin uses browser basic auth, which cookies-style CSRF could abuse).
  router.use((req, res, next) => {
    if (req.method !== 'POST') return next();
    const src = req.get('origin') || req.get('referer');
    if (src) { try { if (new URL(src).host !== req.get('host')) return res.status(403).send('Cross-site request blocked.'); } catch (e) { return res.status(403).send('Bad origin.'); } }
    next();
  });

  // Settings
  router.get('/settings', (req, res) => view(res, 'admin-settings', { s: { ...DEFAULTS, ...settings() } }));
  router.post('/settings', (req, res) => {
    const save = db.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)');
    const limits = { phone: 40, whatsapp: 30, email: 120, address: 200, hero_lede: 500, about_title: 120, about_text: 1500, vision: 500, mission: 800, footer_blurb: 400, other_projects: 600, hero_title: 120, hero_tagline: 80, stat1_num: 12, stat1_label: 60, stat2_num: 12, stat2_label: 60, stat3_num: 12, stat3_label: 60, stat4_num: 12, stat4_label: 60 };
    Object.entries(limits).forEach(([k, max]) => { const v = str(req.body[k], max); if (v) save.run(k, v); });
    save.run('credentials', str(req.body.credentials, 800));
    const ig = str(req.body.instagram, 200);
    let note = 'Settings saved';
    if (!ig) save.run('instagram', '');
    else if (/^https:\/\/(www\.)?instagram\.com\/[A-Za-z0-9._\/-]+\/?(\?.*)?$/i.test(ig)) save.run('instagram', ig);
    else note = 'Settings saved, but the Instagram link was not changed. It must look like https://www.instagram.com/yourname';
    cache = null;
    flash(res, '/admin/settings', note);
  });

  // Services
  router.get('/services', (req, res) => view(res, 'admin-services', { items: services() }));
  router.post('/services', (req, res) => {
    const b = req.body; if (!str(b.title, 80)) return res.status(400).send('Title is required.');
    db.prepare('INSERT INTO services (title, icon, summary, items, sort_order) VALUES (?,?,?,?,?)')
      .run(str(b.title, 80), str(b.icon, 20) || 'building', str(b.summary, 300), str(b.items, 1200), int(b.sort_order, 99));
    flash(res, '/admin/services', 'Service added');
  });
  router.post('/services/:id', (req, res) => {
    const b = req.body; if (!str(b.title, 80)) return res.status(400).send('Title is required.');
    db.prepare('UPDATE services SET title=?, icon=?, summary=?, items=?, sort_order=? WHERE id=?')
      .run(str(b.title, 80), str(b.icon, 20) || 'building', str(b.summary, 300), str(b.items, 1200), int(b.sort_order, 99), int(req.params.id, 0));
    flash(res, '/admin/services', 'Service saved');
  });
  router.post('/services/:id/delete', (req, res) => {
    db.prepare('DELETE FROM services WHERE id=?').run(int(req.params.id, 0));
    flash(res, '/admin/services', 'Service deleted');
  });

  // Team
  router.get('/team', (req, res) => view(res, 'admin-team', { items: team() }));
  router.post('/team', upload.single('photo'), wrap(async (req, res) => {
    const b = req.body; if (!str(b.name, 80)) return res.status(400).send('Name is required.');
    const photo = req.file ? await saveImage(req.file, 600) : '';
    db.prepare('INSERT INTO team (name, role, photo, sort_order) VALUES (?,?,?,?)').run(str(b.name, 80), str(b.role, 80), photo, int(b.sort_order, 99));
    flash(res, '/admin/team', 'Person added');
  }));
  router.post('/team/:id', upload.single('photo'), wrap(async (req, res) => {
    const id = int(req.params.id, 0), b = req.body; if (!str(b.name, 80)) return res.status(400).send('Name is required.');
    const row = db.prepare('SELECT * FROM team WHERE id=?').get(id); if (!row) return res.status(404).send('Not found');
    let photo = row.photo;
    if (req.file) { photo = await saveImage(req.file, 600); removeMedia(row.photo); }
    else if (b.remove_photo) { removeMedia(row.photo); photo = ''; }
    db.prepare('UPDATE team SET name=?, role=?, photo=?, sort_order=? WHERE id=?').run(str(b.name, 80), str(b.role, 80), photo, int(b.sort_order, 99), id);
    flash(res, '/admin/team', 'Person saved');
  }));
  router.post('/team/:id/delete', (req, res) => {
    const id = int(req.params.id, 0), row = db.prepare('SELECT * FROM team WHERE id=?').get(id);
    if (row) { removeMedia(row.photo); db.prepare('DELETE FROM team WHERE id=?').run(id); }
    flash(res, '/admin/team', 'Person deleted');
  });

  // Projects
  router.get('/projects', (req, res) => view(res, 'admin-projects', { items: projects() }));
  router.post('/projects', (req, res) => {
    const b = req.body; if (!str(b.name, 100)) return res.status(400).send('Name is required.');
    const base = slugify(str(b.name, 100)); let slug = base, n = 2;
    while (db.prepare('SELECT id FROM projects WHERE slug = ?').get(slug)) slug = base + '-' + n++;
    const id = db.prepare('INSERT INTO projects (name, place, tag, sort_order, slug) VALUES (?,?,?,?,?)')
      .run(str(b.name, 100), str(b.place, 200), str(b.tag, 40), int(b.sort_order, 99), slug).lastInsertRowid;
    res.redirect('/admin/projects/' + id + '?saved=' + encodeURIComponent('Project created. Add photos below.'));
  });
  router.get('/projects/:id', (req, res) => {
    const p = projects().find(x => x.id === int(req.params.id, 0)); if (!p) return res.status(404).send('Project not found');
    view(res, 'admin-project', { p });
  });
  router.post('/projects/:id', (req, res) => {
    const b = req.body, id = int(req.params.id, 0); if (!str(b.name, 100)) return res.status(400).send('Name is required.');
    db.prepare('UPDATE projects SET name=?, place=?, tag=?, sort_order=?, client=?, year=?, summary=?, scope=? WHERE id=?')
      .run(str(b.name, 100), str(b.place, 200), str(b.tag, 40), int(b.sort_order, 99), str(b.client, 160), str(b.year, 40), str(b.summary, 700), str(b.scope, 900), id);
    flash(res, '/admin/projects/' + id, 'Project saved');
  });
  router.post('/projects/:id/images', upload.array('photos', 12), wrap(async (req, res) => {
    const id = int(req.params.id, 0), p = db.prepare('SELECT * FROM projects WHERE id=?').get(id); if (!p) return res.status(404).send('Not found');
    const files = req.files || []; if (!files.length) return flash(res, '/admin/projects/' + id, 'No valid image chosen (JPG, PNG or WebP, up to 15 MB)');
    const last = db.prepare('SELECT COALESCE(MAX(sort_order),0) AS m FROM project_images WHERE project_id=?').get(id).m;
    const ins = db.prepare('INSERT INTO project_images (project_id, src, alt, sort_order) VALUES (?,?,?,?)');
    for (let i = 0; i < files.length; i++) ins.run(id, await saveImage(files[i], 1600), p.name + ' project photo', last + i + 1);
    flash(res, '/admin/projects/' + id, files.length + ' photo(s) added');
  }));
  router.post('/projects/:id/images/:imageId/delete', (req, res) => {
    const id = int(req.params.id, 0), row = db.prepare('SELECT * FROM project_images WHERE id=? AND project_id=?').get(int(req.params.imageId, 0), id);
    if (row) { db.prepare('DELETE FROM project_images WHERE id=?').run(row.id); removeMedia(row.src); }
    flash(res, '/admin/projects/' + id, 'Photo deleted');
  });
  router.post('/projects/:id/images/:imageId/first', (req, res) => {
    const id = int(req.params.id, 0);
    db.prepare('UPDATE project_images SET sort_order = sort_order + 1 WHERE project_id=?').run(id);
    db.prepare('UPDATE project_images SET sort_order = 0 WHERE id=? AND project_id=?').run(int(req.params.imageId, 0), id);
    flash(res, '/admin/projects/' + id, 'Cover photo changed');
  });
  router.post('/projects/:id/delete', (req, res) => {
    const id = int(req.params.id, 0);
    db.prepare('SELECT src FROM project_images WHERE project_id=?').all(id).forEach(r => removeMedia(r.src));
    db.prepare('DELETE FROM project_images WHERE project_id=?').run(id);
    db.prepare('DELETE FROM projects WHERE id=?').run(id);
    flash(res, '/admin/projects', 'Project deleted');
  });

  // upload errors (size/type) → friendly message
  router.use((err, req, res, next) => {
    if (err && err.name === 'MulterError') return res.status(400).send('Upload problem: ' + err.message + '. Use JPG, PNG or WebP up to 15 MB.');
    next(err);
  });

  return { settings, services, team, projects, projectBySlug, projectNames, router, mediaDir };
};
