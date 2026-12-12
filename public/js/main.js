/* M & I Dynamic Engineering — site behaviour
   Navigation, scroll motion, 3D tilt, counters, lightbox, map zoom and forms.
   Written for the site CSP (script-src 'self'): no inline handlers, no eval. */
document.addEventListener('DOMContentLoaded', () => {
  window.__miReady = true;

  const root = document.documentElement;
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));

  /* ---------- header: glass on scroll, hide on scroll down ---------- */
  const header = document.getElementById('siteHeader');
  const toggle = document.querySelector('.nav__toggle');
  const progress = document.querySelector('.progress');
  const heroCopy = document.querySelector('[data-hero-fade]');
  let lastY = window.scrollY;
  let ticking = false;

  const onScroll = () => {
    const y = window.scrollY;
    const max = Math.max(1, root.scrollHeight - window.innerHeight);
    if (header) {
      header.classList.toggle('is-scrolled', y > 24);
      const menuOpen = document.body.classList.contains('menu-open');
      header.classList.toggle('is-hidden', !menuOpen && y > 260 && y > lastY + 4);
      if (y < lastY - 4) header.classList.remove('is-hidden');
    }
    if (progress) progress.style.setProperty('--sp', clamp(y / max).toFixed(4));
    if (heroCopy && !reduceMotion) {
      const h = clamp(y / (window.innerHeight * 0.75));
      heroCopy.style.setProperty('--hs', h.toFixed(3));
    }
    lastY = y;
    ticking = false;
  };
  window.addEventListener('scroll', () => {
    if (!ticking) { ticking = true; requestAnimationFrame(onScroll); }
  }, { passive: true });
  onScroll();

  /* ---------- mobile menu ---------- */
  const setMenu = (open) => {
    document.body.classList.toggle('menu-open', open);
    if (toggle) {
      toggle.setAttribute('aria-expanded', String(open));
      toggle.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
    }
  };
  if (toggle) {
    toggle.addEventListener('click', () => setMenu(!document.body.classList.contains('menu-open')));
    document.querySelectorAll('.nav__panel a').forEach((a) => a.addEventListener('click', () => setMenu(false)));
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') setMenu(false); });
    window.matchMedia('(min-width: 1061px)').addEventListener('change', (e) => { if (e.matches) setMenu(false); });
  }

  /* ---------- reveal on scroll ---------- */
  const reveals = document.querySelectorAll('.reveal');
  if ('IntersectionObserver' in window && !reduceMotion) {
    const io = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-in');
          io.unobserve(entry.target);
        }
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -6% 0px' });
    reveals.forEach((el) => io.observe(el));
  } else {
    reveals.forEach((el) => el.classList.add('is-in'));
  }

  /* ---------- animated counters ---------- */
  const counters = document.querySelectorAll('[data-count]');
  const runCounter = (el) => {
    const end = parseFloat(el.dataset.count);
    const suffix = el.dataset.suffix || '';
    if (reduceMotion || Number.isNaN(end)) { el.textContent = (Number.isNaN(end) ? el.textContent : end) + suffix; return; }
    const dur = 1700;
    const t0 = performance.now();
    const step = (now) => {
      const p = clamp((now - t0) / dur);
      const eased = 1 - Math.pow(1 - p, 3);
      el.textContent = Math.round(end * eased) + suffix;
      if (p < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  };
  if ('IntersectionObserver' in window) {
    const cio = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) { runCounter(entry.target); cio.unobserve(entry.target); }
      });
    }, { threshold: 0.6 });
    counters.forEach((el) => cio.observe(el));
  } else {
    counters.forEach(runCounter);
  }

  /* ---------- 3D tilt cards ---------- */
  if (finePointer && !reduceMotion) {
    document.querySelectorAll('.tilt').forEach((el) => {
      const max = parseFloat(el.dataset.tilt) || 7;
      el.addEventListener('pointermove', (e) => {
        const r = el.getBoundingClientRect();
        const px = (e.clientX - r.left) / r.width;
        const py = (e.clientY - r.top) / r.height;
        el.style.setProperty('--ry', ((px - 0.5) * 2 * max).toFixed(2) + 'deg');
        el.style.setProperty('--rx', ((0.5 - py) * 2 * max).toFixed(2) + 'deg');
        el.style.setProperty('--mx', (px * 100).toFixed(1) + '%');
        el.style.setProperty('--my', (py * 100).toFixed(1) + '%');
        el.classList.add('is-tilting');
      });
      el.addEventListener('pointerleave', () => {
        el.style.setProperty('--rx', '0deg');
        el.style.setProperty('--ry', '0deg');
        el.classList.remove('is-tilting');
      });
    });
  }

  /* ---------- project lightbox ---------- */
  const dialog = document.getElementById('lightbox');
  if (dialog && typeof dialog.showModal === 'function') {
    const items = Array.from(document.querySelectorAll('[data-lightbox]'));
    const img = dialog.querySelector('.lightbox__img');
    const cap = dialog.querySelector('.lightbox__cap');
    let index = 0;
    const show = (i) => {
      index = (i + items.length) % items.length;
      const el = items[index];
      const source = el.querySelector('img');
      img.src = el.dataset.full || source.currentSrc || source.src;
      img.alt = source.alt;
      cap.textContent = el.dataset.caption || source.alt;
    };
    items.forEach((el, i) => el.addEventListener('click', () => { show(i); dialog.showModal(); }));
    dialog.querySelector('[data-lb-close]').addEventListener('click', () => dialog.close());
    dialog.querySelector('[data-lb-prev]').addEventListener('click', () => show(index - 1));
    dialog.querySelector('[data-lb-next]').addEventListener('click', () => show(index + 1));
    dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });
    dialog.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowLeft') show(index - 1);
      if (e.key === 'ArrowRight') show(index + 1);
    });
  }

  /* ---------- contact map zoom ---------- */
  const mapPreview = document.querySelector('.map-preview');
  if (mapPreview) {
    const canvas = mapPreview.querySelector('.map-canvas');
    const zoomIn = mapPreview.querySelector('.map-zoom-in');
    const zoomOut = mapPreview.querySelector('.map-zoom-out');
    let zoom = 1;
    const updateZoom = () => {
      canvas.style.transform = `scale(${zoom})`;
      zoomOut.disabled = zoom <= 1;
      zoomIn.disabled = zoom >= 1.8;
    };
    zoomIn.addEventListener('click', () => { zoom = Math.min(1.8, zoom + 0.2); updateZoom(); });
    zoomOut.addEventListener('click', () => { zoom = Math.max(1, zoom - 0.2); updateZoom(); });
    updateZoom();
  }

  /* ---------- admin confirmations ---------- */
  document.querySelectorAll('form[data-confirm]').forEach((form) => form.addEventListener('submit', (event) => {
    if (!window.confirm(form.dataset.confirm)) event.preventDefault();
  }));

  /* ---------- forms (same endpoints as before) ---------- */
  const handleForm = (form, { url, json, success }) => {
    if (!form) return;
    const status = form.querySelector('.form-status');
    const button = form.querySelector('button[type="submit"]');
    const say = (text, kind) => {
      if (!status) return;
      status.textContent = text;
      status.classList.toggle('is-ok', kind === 'ok');
      status.classList.toggle('is-error', kind === 'error');
    };
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      say('Sending…');
      if (button) button.disabled = true;
      try {
        const body = json ? JSON.stringify(Object.fromEntries(new FormData(form).entries())) : new FormData(form);
        const res = await fetch(url, { method: 'POST', headers: json ? { 'Content-Type': 'application/json' } : undefined, body });
        const data = await res.json().catch(() => ({}));
        if (!data.success) throw new Error(data.error || 'Submission failed. Please try again.');
        say(data.emailSent === false ? success.saved : success.sent, 'ok');
        form.reset();
      } catch (err) {
        say(err.message || 'Submission failed. Please try again.', 'error');
      } finally {
        if (button) button.disabled = false;
      }
    });
  };

  handleForm(document.getElementById('inquiryForm'), {
    url: '/api/inquiry', json: true,
    success: {
      sent: 'Inquiry submitted. We will contact you shortly.',
      saved: 'Inquiry saved. Our team will contact you shortly.'
    }
  });
  handleForm(document.getElementById('careerForm'), {
    url: '/api/careers',
    success: { sent: 'Application submitted. Thank you.', saved: 'Application saved. Thank you.' }
  });
  handleForm(document.getElementById('tenderForm'), {
    url: '/api/tender',
    success: {
      sent: 'Tender submitted successfully. Our team will review it shortly.',
      saved: 'Tender saved, but email notification could not be sent. Our team can still access it.'
    }
  });
});


/* 3D scene: loaded only after the page is interactive, and skipped on phones,
   low-memory devices and data-saver mode so the site stays fast there. */
(function () {
  var holders = document.querySelectorAll('[data-scene]');
  if (!holders.length) return;
  var nav = navigator, conn = nav.connection || {};
  var weak = window.innerWidth < 820 || conn.saveData || /(^|-)2g$/.test(conn.effectiveType || '') ||
    (nav.deviceMemory && nav.deviceMemory <= 4) || (nav.hardwareConcurrency && nav.hardwareConcurrency <= 4) ||
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (weak) {
    holders.forEach(function (h) { h.classList.add('is-fallback'); });
    return;
  }
  function load() {
    var s = document.createElement('script');
    s.src = '/js/scene.js';
    s.async = true;
    document.body.appendChild(s);
  }
  function later() { (window.requestIdleCallback || function (f) { setTimeout(f, 400); })(load, { timeout: 2500 }); }
  if (document.readyState === 'complete') later(); else window.addEventListener('load', later);
})();
