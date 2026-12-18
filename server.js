require('dotenv').config();
const path = require('path');
const fs = require('fs');
const express = require('express');
const helmet = require('helmet');
const compression = require('compression');
const cors = require('cors');
const multer = require('multer');
const sanitizeHtml = require('sanitize-html');
const nodemailer = require('nodemailer');
const basicAuth = require('express-basic-auth');
const Database = require('better-sqlite3');
const crypto = require('crypto');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      styleSrc: ["'self'"],
      scriptSrc: ["'self'"],
      frameSrc: ['https://www.google.com', 'https://www.google.co.tz', 'https://maps.google.com']
    }
  }
}));
app.get('/healthz', (req, res) => res.type('text').send('ok'));
app.use(compression());
app.use(cors());
app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public'), {
  maxAge: '30d',
  setHeaders: (res, file) => { if (/\.(css|js)$/.test(file)) res.setHeader('Cache-Control', 'public, max-age=3600'); }
}));

app.set('views', path.join(__dirname, 'views'));
app.set('view engine', 'ejs');

// Lets the navigation highlight the current page
app.use((req, res, next) => {
  res.locals.currentPath = req.path;
  next();
});

// DB init
const dbPath = process.env.DB_PATH || path.join(__dirname, 'data', 'site.db');
fs.mkdirSync(path.dirname(dbPath), { recursive: true });
const db = new Database(dbPath);
db.pragma('journal_mode = WAL');
db.prepare(`CREATE TABLE IF NOT EXISTS admin_credentials (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  password_hash TEXT NOT NULL,
  password_salt TEXT NOT NULL
)`).run();
db.prepare(`CREATE TABLE IF NOT EXISTS inquiries (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  fullname TEXT,
  company TEXT,
  phone TEXT,
  email TEXT,
  service TEXT,
  location TEXT,
  budget TEXT,
  message TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
)`).run();

db.prepare(`CREATE TABLE IF NOT EXISTS tenders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tender_title TEXT,
  contact_name TEXT,
  email TEXT,
  phone TEXT,
  company TEXT,
  notes TEXT,
  documents TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
)`).run();

db.prepare(`CREATE TABLE IF NOT EXISTS applications (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  fullname TEXT,
  email TEXT,
  phone TEXT,
  position TEXT,
  cover_letter TEXT,
  cv_path TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
)`).run();

// File uploads
const uploadDir = path.resolve(process.env.UPLOAD_DIR || path.join(__dirname, 'uploads'));
fs.mkdirSync(uploadDir, { recursive: true });
const content = require('./lib/content')({ db, uploadDir });
app.use('/media', express.static(content.mediaDir, { maxAge: '30d', immutable: true }));
app.use((req, res, next) => { res.locals.cfg = content.settings(); next(); });
require('./lib/seo')(app, { content });
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadDir),
  filename: (req, file, cb) => {
    const unique = Date.now() + '-' + Math.round(Math.random() * 1e9);
    cb(null, unique + '-' + file.originalname.replace(/[^a-zA-Z0-9.\-_]/g, '_'));
  }
});
const upload = multer({ storage, limits: { fileSize: 20 * 1024 * 1024 } });

const adminCollections = {
  inquiries: { table: 'inquiries', filename: 'inquiries.csv' },
  tenders: { table: 'tenders', filename: 'tenders.csv' },
  applications: { table: 'applications', filename: 'applications.csv' }
};

function getAdminCollection(type) {
  return adminCollections[type] || null;
}

function csvValue(value) {
  return `"${String(value ?? '').replace(/"/g, '""')}"`;
}

function removeUploadedFile(filename) {
  if (!filename) return;
  const safeName = path.basename(filename);
  const filePath = path.join(uploadDir, safeName);
  if (filePath.startsWith(uploadDir + path.sep)) fs.rmSync(filePath, { force: true });
}

// Mailer
const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST || 'smtp.example.com',
  port: process.env.SMTP_PORT ? Number(process.env.SMTP_PORT) : 587,
  secure: process.env.SMTP_SECURE === 'true',
  auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined
});

function sendAdminEmail(subject, html) {
  const admin = process.env.NOTIFY_EMAIL;
  if (!admin || !process.env.SMTP_HOST || process.env.SMTP_HOST === 'smtp.example.com' || !process.env.SMTP_USER || !process.env.SMTP_PASS) {
    return Promise.reject(new Error('SMTP notification settings are incomplete.'));
  }
  return transporter.sendMail({
    from: process.env.FROM_EMAIL || admin,
    to: admin,
    subject,
    html
  });
}

function respondAfterNotification(res, subject, html) {
  return sendAdminEmail(subject, html)
    .then(() => res.json({ success: true, emailSent: true }))
    .catch((emailError) => {
      console.error(`${subject} email notification failed:`, emailError.message);
      res.status(202).json({ success: true, emailSent: false, warning: 'Information saved, but email notification could not be sent.' });
    });
}

function sanitize(input){
  return sanitizeHtml(String(input || ''), { allowedTags: [], allowedAttributes: {} }).trim();
}

// Routes - frontend pages
app.use(require('./lib/i18n').middleware);
app.get('/', (req, res) => res.render('index', {
  site: { name: 'M & I Dynamic Engineering Ltd' }, projectNames: content.projectNames(),
  featured: content.projects().filter(p => p.images.length).slice(0, 3)
}));
app.get('/how-we-work', (req, res) => res.render('how-we-work'));
app.get('/about', (req, res) => res.render('about'));
app.get('/services', (req, res) => res.render('services', { services: content.services() }));
app.get('/team', (req, res) => res.render('team', { people: content.team() }));
app.get('/equipment', (req, res) => res.render('equipment'));
app.get('/projects', (req, res) => res.render('projects', { projects: content.projects() }));
app.get('/projects/:slug', (req, res, next) => {
  const all = content.projects(), i = all.findIndex(p => p.slug === req.params.slug);
  if (i < 0) return next();
  const p = all[i];
  res.locals.ogImage = res.locals.baseUrl + (p.images[0] ? p.images[0].src : '/images/og-image.jpg');
  res.render('project', { p, prev: all[(i + all.length - 1) % all.length], next: all[(i + 1) % all.length], total: all.length });
});
app.get('/contact', (req, res) => res.render('contact'));
app.get('/careers', (req, res) => res.render('careers'));
app.get('/tender', (req, res) => res.render('tender'));
app.get('/privacy', (req, res) => res.render('privacy'));

// API endpoints
app.post('/api/inquiry', (req, res) => {
  try {
    const { fullname, company, phone, email, service, location, budget, message } = req.body;
    const stmt = db.prepare(`INSERT INTO inquiries (fullname, company, phone, email, service, location, budget, message) VALUES (?,?,?,?,?,?,?,?)`);
    stmt.run(sanitize(fullname), sanitize(company), sanitize(phone), sanitize(email), sanitize(service), sanitize(location), sanitize(budget), sanitize(message));
    respondAfterNotification(res, 'New Inquiry', `<p>New inquiry from ${sanitize(fullname)} (${sanitize(email)})</p><pre>${sanitize(message)}</pre>`);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

app.post('/api/tender', upload.array('documents', 5), (req, res) => {
  try {
    const files = req.files ? req.files.map(f => f.filename).join(',') : '';
    const { tender_title, contact_name, email, phone, company, notes } = req.body;
    const stmt = db.prepare(`INSERT INTO tenders (tender_title, contact_name, email, phone, company, notes, documents) VALUES (?,?,?,?,?,?,?)`);
    stmt.run(sanitize(tender_title), sanitize(contact_name), sanitize(email), sanitize(phone), sanitize(company), sanitize(notes), files);
    respondAfterNotification(res, 'New Tender Submission', `<p>Tender: ${sanitize(tender_title)} by ${sanitize(contact_name)}</p>`);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

app.post('/api/careers', upload.single('cv'), (req, res) => {
  try {
    const cv = req.file ? req.file.filename : '';
    const { fullname, email, phone, position, cover_letter } = req.body;
    const stmt = db.prepare(`INSERT INTO applications (fullname, email, phone, position, cover_letter, cv_path) VALUES (?,?,?,?,?,?)`);
    stmt.run(sanitize(fullname), sanitize(email), sanitize(phone), sanitize(position), sanitize(cover_letter), cv);
    respondAfterNotification(res, 'New Job Application', `<p>Applicant: ${sanitize(fullname)} for ${sanitize(position)}</p>`);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// Admin
const adminUser = process.env.ADMIN_USER || 'admin';
const adminPass = process.env.ADMIN_PASS || 'changeme';
const adminCredentials = db.prepare('SELECT password_hash, password_salt FROM admin_credentials WHERE id = 1');
const saveAdminPassword = db.prepare('INSERT OR REPLACE INTO admin_credentials (id, password_hash, password_salt) VALUES (1, ?, ?)');

function hashAdminPassword(password, salt) {
  return crypto.scryptSync(password, salt, 64).toString('hex');
}

function passwordMatches(password, salt, expectedHash) {
  const actualHash = Buffer.from(hashAdminPassword(password, salt), 'hex');
  const storedHash = Buffer.from(expectedHash, 'hex');
  return actualHash.length === storedHash.length && crypto.timingSafeEqual(actualHash, storedHash);
}

if (!adminCredentials.get()) {
  const salt = crypto.randomBytes(16).toString('hex');
  saveAdminPassword.run(hashAdminPassword(adminPass, salt), salt);
}

app.use('/admin', basicAuth({
  authorizer: (username, password) => {
    const credentials = adminCredentials.get();
    return username === adminUser && passwordMatches(password, credentials.password_salt, credentials.password_hash);
  },
  challenge: true
}));

app.use('/admin', content.router);

app.get('/admin', (req, res) => {
  const inquiries = db.prepare('SELECT * FROM inquiries ORDER BY datetime(created_at) DESC, id DESC LIMIT 200').all();
  const tenders = db.prepare('SELECT * FROM tenders ORDER BY datetime(created_at) DESC, id DESC LIMIT 200').all();
  const applications = db.prepare('SELECT * FROM applications ORDER BY datetime(created_at) DESC, id DESC LIMIT 200').all();
  res.render('admin', { inquiries, tenders, applications, passwordUpdated: req.query.password === 'updated' });
});

app.post('/admin/password', (req, res) => {
  const { current_password: currentPassword, new_password: newPassword, confirm_password: confirmPassword } = req.body;
  const credentials = adminCredentials.get();

  if (!passwordMatches(currentPassword || '', credentials.password_salt, credentials.password_hash)) {
    return res.status(400).send('Current password is incorrect.');
  }
  if (typeof newPassword !== 'string' || newPassword.length < 12) {
    return res.status(400).send('New password must be at least 12 characters long.');
  }
  if (newPassword !== confirmPassword) {
    return res.status(400).send('New password and confirmation do not match.');
  }

  const salt = crypto.randomBytes(16).toString('hex');
  saveAdminPassword.run(hashAdminPassword(newPassword, salt), salt);
  res.redirect('/admin?password=updated');
});

app.get('/admin/export/:type', (req, res) => {
  const collection = getAdminCollection(req.params.type);
  if (!collection) return res.status(404).send('Unknown collection');
  const rows = db.prepare(`SELECT * FROM ${collection.table} ORDER BY datetime(created_at) DESC, id DESC`).all();
  const headers = rows.length ? Object.keys(rows[0]) : Object.keys(db.prepare(`PRAGMA table_info(${collection.table})`).all().reduce((result, column) => { result[column.name] = ''; return result; }, {}));
  const csv = [headers.map(csvValue).join(','), ...rows.map(row => headers.map(header => csvValue(row[header])).join(','))].join('\r\n');
  res.attachment(collection.filename).type('text/csv').send(csv);
});

app.get('/admin/download/:type/:id/:file?', (req, res) => {
  const collection = getAdminCollection(req.params.type);
  if (!collection) return res.status(404).send('Unknown collection');
  const id = Number.parseInt(req.params.id, 10);
  if (!Number.isInteger(id)) return res.status(400).send('Invalid record id');
  const row = db.prepare(`SELECT * FROM ${collection.table} WHERE id = ?`).get(id);
  if (!row) return res.status(404).send('Record not found');
  const filename = req.params.file || '';
  const storedFile = collection.table === 'tenders' ? row.documents.split(',').find(file => path.basename(file) === filename) : row.cv_path;
  if (!storedFile || path.basename(storedFile) !== filename) return res.status(404).send('File not found');
  const filePath = path.join(uploadDir, path.basename(storedFile));
  if (!fs.existsSync(filePath)) return res.status(404).send('File not found');
  res.download(filePath, path.basename(storedFile));
});

app.post('/admin/delete/:type/:id', (req, res) => {
  const collection = getAdminCollection(req.params.type);
  if (!collection) return res.status(404).send('Unknown collection');
  const id = Number.parseInt(req.params.id, 10);
  if (!Number.isInteger(id)) return res.status(400).send('Invalid record id');
  const row = db.prepare(`SELECT * FROM ${collection.table} WHERE id = ?`).get(id);
  if (!row) return res.status(404).send('Record not found');
  if (collection.table === 'tenders') row.documents.split(',').forEach(removeUploadedFile);
  if (collection.table === 'applications') removeUploadedFile(row.cv_path);
  db.prepare(`DELETE FROM ${collection.table} WHERE id = ?`).run(id);
  res.redirect('/admin');
});

// Start
app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
