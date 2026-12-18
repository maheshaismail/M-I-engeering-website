'use strict';
/* Search and AI-search optimisation: canonical URLs, structured data (JSON-LD),
   robots.txt, sitemap.xml and llms.txt, all built from the site's own content. */
const BUILT = new Date().toISOString().slice(0, 10);
const PAGES = [
  ['/', 'Home', 1.0, 'weekly'], ['/services', 'Services', 0.9, 'monthly'], ['/projects', 'Projects', 0.9, 'monthly'],
  ['/about', 'About us', 0.8, 'monthly'], ['/how-we-work', 'How we work', 0.7, 'monthly'], ['/team', 'Our team', 0.6, 'monthly'], ['/equipment', 'Equipment', 0.6, 'monthly'],
  ['/contact', 'Contact', 0.8, 'monthly'], ['/tender', 'Submit a tender', 0.5, 'yearly'], ['/careers', 'Careers', 0.5, 'monthly'],
  ['/privacy', 'Privacy notice', 0.2, 'yearly']
];
const AI_BOTS = ['GPTBot', 'OAI-SearchBot', 'ChatGPT-User', 'ClaudeBot', 'Claude-SearchBot', 'Claude-User', 'PerplexityBot', 'Perplexity-User', 'Google-Extended', 'Applebot-Extended', 'Bingbot', 'Googlebot'];

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const ld = (o) => JSON.stringify(o).replace(/</g, '\\u003c');

module.exports = function mountSeo(app, { content }) {
  const baseOf = (req) => (process.env.SITE_URL || (req.get('x-forwarded-proto') || req.protocol) + '://' + req.get('host')).replace(/\/+$/, '');

  function faqs(cfg) {
    const sv = content.services().map(s => s.title);
    const pr = content.projectNames();
    const list = (a) => a.length > 1 ? a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1] : (a[0] || '');
    return [
      ['What does M & I Dynamic Engineering Ltd do?', 'M & I Dynamic Engineering Ltd is a Tanzania-based construction company. Its services are ' + list(sv) + ', delivered for public and private sector clients across Tanzania.'],
      ['Is M & I Dynamic Engineering Ltd a registered contractor?', 'Yes. It is registered as a Class VI Civil and Building Contractor by the Contractors Registration Board (CRB) of Tanzania.'],
      ['Where is the company based?', 'The office is at ' + cfg.address + '.'],
      ['How can I request a quote or submit a tender?', 'Use the quote form on the Contact page, the tender form on the Submit a Tender page, call ' + cfg.phone + ', or send a message on WhatsApp. You can also email ' + cfg.email + '.'],
      ['Which projects has the company worked on?', 'Selected projects include ' + list(pr) + '. See the Projects page for photos.']
    ];
  }

  app.use((req, res, next) => {
    if (req.path.startsWith('/admin') || req.path.startsWith('/api')) res.set('X-Robots-Tag', 'noindex, nofollow');
    const base = baseOf(req), cfg = res.locals.cfg || content.settings();
    res.locals.baseUrl = base;
    res.locals.canonical = base + (req.path === '/' ? '/' : req.path.replace(/\/+$/, ''));
    res.locals.ogImage = base + '/images/og-image.jpg';
    if (req.method !== 'GET' || req.path.startsWith('/admin') || req.path.startsWith('/api') || /\.[a-z0-9]+$/i.test(req.path)) return next();

    const services = content.services();
    const addr = { '@type': 'PostalAddress', streetAddress: cfg.address, addressCountry: 'TZ' };
    if (/dar es salaam/i.test(cfg.address)) addr.addressLocality = 'Dar es Salaam';
    const org = {
      '@context': 'https://schema.org', '@type': 'GeneralContractor', '@id': base + '/#organization',
      name: 'M & I Dynamic Engineering Ltd', alternateName: ['M&I Dynamic Engineering Limited', 'M & I Dynamic Engineering'],
      url: base + '/', logo: base + '/images/logo.png', image: res.locals.ogImage,
      description: 'Class VI Civil and Building Contractor registered with the Contractors Registration Board (CRB), delivering civil, building and industrial projects across Tanzania.',
      telephone: cfg.phoneTel, email: cfg.email, address: addr, sameAs: cfg.instagram ? [cfg.instagram] : undefined,
      areaServed: { '@type': 'Country', name: 'Tanzania' },
      knowsAbout: services.map(s => s.title),
      hasOfferCatalog: { '@type': 'OfferCatalog', name: 'Construction services', itemListElement: services.map(s => ({ '@type': 'Offer', itemOffered: { '@type': 'Service', name: s.title, description: s.summary } })) }
    };
    const out = [ld(org)];
    if (req.path === '/') {
      out.push(ld({ '@context': 'https://schema.org', '@type': 'WebSite', '@id': base + '/#website', url: base + '/', name: 'M & I Dynamic Engineering Ltd', publisher: { '@id': base + '/#organization' }, inLanguage: 'en' }));
      const f = faqs(cfg); res.locals.faqs = f;
      out.push(ld({ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: f.map(q => ({ '@type': 'Question', name: q[0], acceptedAnswer: { '@type': 'Answer', text: q[1] } })) }));
    } else if (/^\/projects\/[a-z0-9-]+$/.test(req.path) && content.projectBySlug(req.path.split('/')[2])) {
      const pr = content.projectBySlug(req.path.split('/')[2]);
      out.push(ld({ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Home', item: base + '/' }, { '@type': 'ListItem', position: 2, name: 'Projects', item: base + '/projects' },
        { '@type': 'ListItem', position: 3, name: pr.name, item: base + pr.url }] }));
      out.push(ld({ '@context': 'https://schema.org', '@type': 'CreativeWork', name: pr.name, description: pr.summary, url: base + pr.url,
        creator: { '@id': base + '/#organization' }, locationCreated: pr.place ? { '@type': 'Place', name: pr.place } : undefined,
        image: pr.images.slice(0, 6).map(i => base + i.src) }));
    } else {
      const page = PAGES.find(p => p[0] === res.locals.canonical.slice(base.length));
      if (page) out.push(ld({ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Home', item: base + '/' }, { '@type': 'ListItem', position: 2, name: page[1], item: base + page[0] }] }));
    }
    res.locals.jsonLd = out;
    next();
  });

  app.get('/robots.txt', (req, res) => {
    const base = baseOf(req);
    const rules = ['User-agent: *', 'Allow: /', 'Disallow: /admin', 'Disallow: /api/', ''];
    AI_BOTS.forEach(b => rules.push('User-agent: ' + b, 'Allow: /', 'Disallow: /admin', 'Disallow: /api/', ''));
    rules.push('Sitemap: ' + base + '/sitemap.xml');
    res.type('text/plain').send(rules.join('\n') + '\n');
  });

  app.get('/sitemap.xml', (req, res) => {
    const base = baseOf(req);
    const imgs = content.projects().flatMap(p => p.images.map(i => i.src));
    const projUrls = content.projects().map(p => '  <url><loc>' + esc(base + p.url) + '</loc><lastmod>' + BUILT + '</lastmod><changefreq>monthly</changefreq><priority>0.7</priority>' +
      p.images.slice(0, 10).map(i => '<image:image><image:loc>' + esc(base + i.src) + '</image:loc></image:image>').join('') + '</url>');
    const urls = PAGES.map(p => '  <url><loc>' + esc(base + p[0]) + '</loc><lastmod>' + BUILT + '</lastmod><changefreq>' + p[3] + '</changefreq><priority>' + p[2].toFixed(1) + '</priority>' +
      (p[0] === '/projects' ? imgs.slice(0, 50).map(s => '<image:image><image:loc>' + esc(base + s) + '</image:loc></image:image>').join('') : '') + '</url>');
    res.type('application/xml').send('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n' + urls.concat(projUrls).join('\n') + '\n</urlset>\n');
  });

  app.get('/llms.txt', (req, res) => {
    const base = baseOf(req), cfg = content.settings();
    const lines = [
      '# M & I Dynamic Engineering Ltd', '',
      '> Tanzania-based Class VI Civil and Building Contractor (registered with the Contractors Registration Board, CRB), delivering civil, building and industrial projects for public and private sector clients.', '',
      '## Contact', '- Address: ' + cfg.address, '- Phone and WhatsApp: ' + cfg.phone, '- Email: ' + cfg.email, ...(cfg.instagram ? ['- Instagram: ' + cfg.instagram] : []), '- Website: ' + base + '/', '',
      '## Services', ...content.services().map(s => '- ' + s.title + ': ' + s.summary + (s.list.length ? ' (' + s.list.join('; ') + ')' : '')), '',
      '## Selected projects', ...content.projects().map(p => '- ' + p.name + (p.client ? ' (client: ' + p.client + ')' : '') + (p.place ? ', ' + p.place : '') + (p.tag ? ' [' + p.tag + ']' : '') + ': ' + base + p.url), '',
      '## Pages', ...PAGES.filter(p => p[0] !== '/privacy').map(p => '- [' + p[1] + '](' + base + p[0] + ')'), '',
      '## Company profile', '- [Company profile 2026 (PDF)](' + base + '/docs/M-I-Dynamic-Company-Profile-2026.pdf)', ''
    ];
    res.type('text/plain').send(lines.join('\n'));
  });
};
