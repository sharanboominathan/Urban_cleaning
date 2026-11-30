/* ==========================================================================
   app.js - shared UI helpers, public header/footer, auth guard, notifications
   ========================================================================== */
(function () {
  const ROOT = document.body.dataset.root || '';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const ic = (name, cls) => `<i data-lucide="${name}"${cls ? ` class="${cls}"` : ''}></i>`;
  const icons = () => { try { window.lucide && lucide.createIcons(); } catch (e) { /* offline: icons degrade gracefully */ } };
  const initials = (n) => String(n || '?').trim().split(/\s+/).slice(0, 2).map(w => w[0]).join('').toUpperCase();
  const fmtDate = (d) => { if (!d) return '—'; const x = new Date(d.length === 10 ? d + 'T12:00:00' : d); return x.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }); };
  const fmtShort = (d) => { if (!d) return '—'; const x = new Date(d.length === 10 ? d + 'T12:00:00' : d); return x.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }); };
  const fmtDT = (d) => d ? new Date(d.length === 10 ? d + 'T12:00:00' : d).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : '—';
  const ago = (iso) => {
    const s = Math.max(1, (Date.now() - new Date(iso)) / 1000);
    if (s < 60) return 'just now'; if (s < 3600) return Math.floor(s / 60) + ' min ago';
    if (s < 86400) return Math.floor(s / 3600) + ' hr ago'; return Math.floor(s / 86400) + ' d ago';
  };
  const slotLabel = (id) => { const s = Store.slot(id); return s ? s.label : '—'; };
  const svcName = (id) => (Store.service(id) || {}).name || id;

  // ---- toast ----------------------------------------------------------------
  function toast(msg, type = 'success') {
    let host = $('.toasts');
    if (!host) { host = document.createElement('div'); host.className = 'toasts'; host.setAttribute('aria-live', 'polite'); document.body.appendChild(host); }
    const t = document.createElement('div');
    t.className = 'toast ' + type;
    t.innerHTML = `${ic(type === 'error' ? 'alert-circle' : type === 'warn' ? 'alert-triangle' : 'check-circle-2')}<div>${msg}</div>`;
    host.appendChild(t); icons();
    setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 300); }, 3800);
  }
  window.addEventListener('sb:error', e => toast(e.detail, 'error'));

  // ---- modal ----------------------------------------------------------------
  function modal({ title, html, footer = [], wide = false, onMount }) {
    const back = document.createElement('div');
    back.className = 'modal-back';
    back.innerHTML = `<div class="modal ${wide ? 'wide' : ''}" role="dialog" aria-modal="true" aria-label="${esc(title)}">
      <div class="modal-head"><h3>${esc(title)}</h3><button class="icon-btn" data-x aria-label="Close">${ic('x')}</button></div>
      <div class="modal-body"></div>${footer.length ? '<div class="modal-foot"></div>' : ''}</div>`;
    const body = $('.modal-body', back);
    if (typeof html === 'string') body.innerHTML = html; else body.appendChild(html);
    const close = () => { back.remove(); document.removeEventListener('keydown', onKey); };
    const onKey = (e) => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', onKey);
    back.addEventListener('mousedown', e => { if (e.target === back) close(); });
    $('[data-x]', back).onclick = close;
    const foot = $('.modal-foot', back);
    footer.forEach(f => {
      const b = document.createElement('button');
      b.className = 'btn ' + (f.cls || 'btn-outline'); b.innerHTML = (f.icon ? ic(f.icon) : '') + esc(f.label);
      b.onclick = () => f.onClick ? f.onClick(close, b) : close();
      foot.appendChild(b);
    });
    document.body.appendChild(back); icons();
    if (onMount) onMount(back, close);
    return { el: back, close };
  }
  function confirmBox(message, { title = 'Please confirm', ok = 'Confirm', cls = 'btn-primary' } = {}) {
    return new Promise(res => {
      let done = false;
      const m = modal({ title, html: `<p class="muted" style="margin:0">${message}</p>`, footer: [
        { label: 'Cancel', onClick: (c) => { done = true; c(); res(false); } },
        { label: ok, cls, onClick: (c) => { done = true; c(); res(true); } }] });
      const obs = new MutationObserver(() => { if (!document.body.contains(m.el) && !done) { done = true; res(false); obs.disconnect(); } });
      obs.observe(document.body, { childList: true });
    });
  }

  // ---- bits -----------------------------------------------------------------
  const badge = (s) => `<span class="badge b-${s}">${esc((Store.STATUS[s] || {}).short || s)}</span>`;
  const stars = (n, size) => {
    n = Math.round(n * 2) / 2; let h = '';
    for (let i = 1; i <= 5; i++) h += `<svg class="${i <= Math.round(n) ? '' : 'off'}" viewBox="0 0 24 24" ${size ? `style="width:${size}px;height:${size}px"` : ''}><path d="M12 2l3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1z" fill="currentColor"/></svg>`;
    return `<span class="stars" aria-label="${n} out of 5">${h}</span>`;
  };
  function starInput(host, initial = 0, onChange) {
    let val = initial;
    host.classList.add('star-input'); host.setAttribute('role', 'radiogroup');
    const paint = () => $$('button', host).forEach((b, i) => b.classList.toggle('on', i < val));
    host.innerHTML = [1, 2, 3, 4, 5].map(i => `<button type="button" role="radio" aria-label="${i} star${i > 1 ? 's' : ''}"><svg viewBox="0 0 24 24"><path d="M12 2l3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1z"/></svg></button>`).join('');
    $$('button', host).forEach((b, i) => b.onclick = () => { val = i + 1; paint(); onChange && onChange(val); });
    paint();
    return { get value() { return val; } };
  }
  function empty(icon, title, text, cta) {
    return `<div class="empty"><div class="ei">${ic(icon)}</div><h3>${esc(title)}</h3><p>${esc(text)}</p>${cta || ''}</div>`;
  }
  function skeleton(rows = 3, h = 84) { return Array.from({ length: rows }, () => `<div class="skeleton" style="height:${h}px;margin-bottom:12px"></div>`).join(''); }

  // Resize image client-side so LocalStorage stays within quota.
  function readImage(file, maxW = 640) {
    return new Promise((res, rej) => {
      if (!/^image\//.test(file.type)) return rej(new Error('Please choose an image file.'));
      const r = new FileReader();
      r.onerror = () => rej(new Error('Could not read file.'));
      r.onload = () => {
        const img = new Image();
        img.onerror = () => rej(new Error('Invalid image.'));
        img.onload = () => {
          const k = Math.min(1, maxW / img.width), c = document.createElement('canvas');
          c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
          c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
          res(c.toDataURL('image/jpeg', 0.72));
        };
        img.src = r.result;
      };
      r.readAsDataURL(file);
    });
  }
  function lightbox(src) {
    modal({ title: 'Photo preview', html: `<img src="${src}" alt="Cleaning photo" style="width:100%;border-radius:12px">`, wide: true });
  }
  document.addEventListener('click', e => { const im = e.target.closest('.photos img'); if (im) lightbox(im.src); });

  // ---- auth -----------------------------------------------------------------
  const homeFor = (role) => ROOT + ({ customer: 'customer-dashboard.html', admin: 'admin/dashboard.html', employee: 'employee/dashboard.html' }[role]);
  const Auth = {
    require(role) {
      const s = Store.session(); const u = Store.currentUser();
      if (!s || s.role !== role || !u) { location.replace(ROOT + (role === 'admin' ? 'admin/login.html?x=1' : 'login.html?role=' + role) + '&next=' + encodeURIComponent(location.pathname.split('/').pop() + location.search)); return false; }
      return true;
    },
    logout() { const a = (Store.session() || {}).role === 'admin'; Store.logout(); location.href = ROOT + (a ? 'admin/login.html' : 'login.html'); },
    homeFor
  };

  // ---- notifications bell ---------------------------------------------------
  function bell(host) {
    const s = Store.session(); if (!s) { host.innerHTML = ''; return; }
    const render = () => {
      const list = Store.notificationsFor(s.role, s.id); const unread = list.filter(n => !n.read).length;
      host.innerHTML = `<div class="bell"><button class="icon-btn" aria-label="Notifications" data-b>${ic('bell')}</button>${unread ? `<span class="dot">${unread}</span>` : ''}</div>`;
      icons();
      $('[data-b]', host).onclick = (e) => {
        e.stopPropagation();
        const ex = $('.bell-panel', host); if (ex) { ex.remove(); return; }
        const p = document.createElement('div'); p.className = 'bell-panel';
        p.innerHTML = `<div class="bell-head">Notifications <button class="btn btn-ghost btn-sm" data-r>Mark all read</button></div><div class="bell-list">${list.length ? list.slice(0, 25).map(n => `<div class="bell-item ${n.read ? '' : 'unread'}"><div class="bi-i">${ic(n.icon || 'bell')}</div><div><b>${esc(n.title)}</b>${esc(n.text)}<br><time>${ago(n.at)}</time></div></div>`).join('') : empty('bell-off', 'All caught up', 'No notifications yet.')}</div>`;
        $('.bell', host).appendChild(p); icons();
        $('[data-r]', p).onclick = () => { list.forEach(n => n.read = true); Store.save(); render(); };
        setTimeout(() => document.addEventListener('click', function f(ev) { if (!p.contains(ev.target)) { p.remove(); document.removeEventListener('click', f); } }), 0);
      };
    };
    render();
    window.addEventListener('sb:update', render);
    return render;
  }

  // ---- public header / footer ----------------------------------------------
  const logoHTML = (href) => `<a class="logo" href="${href}" aria-label="SparkBath home"><span class="logo-mark">${ic('sparkles')}</span><span>Spark<b>Bath</b></span></a>`;
  function mountPublic(active) {
    const u = Store.currentUser();
    const link = (href, label, key) => `<a class="nl ${active === key ? 'active' : ''}" href="${href}">${label}</a>`;
    const hdr = document.createElement('header'); hdr.className = 'site-header';
    hdr.innerHTML = `<div class="demo-banner" style="font-size:.74rem;padding:5px 10px">Prototype · demo pricing</div><div class="container inner">${logoHTML(ROOT + 'index.html')}
      <nav class="nav" id="nav" aria-label="Main">${link(ROOT + 'index.html', 'Home', 'home')}${link(ROOT + 'services.html', 'Services', 'services')}${link(ROOT + 'index.html#partner', 'For Apartments', 'partner')}${link(ROOT + 'index.html#reviews', 'Reviews', 'reviews')}${link(ROOT + 'index.html#faq', 'FAQ', 'faq')}</nav>
      <div class="nav-cta">${u ? `<a class="btn btn-ghost btn-sm hide-m" href="${homeFor(u.role)}">${ic('layout-dashboard')} ${u.role === 'customer' ? 'My Dashboard' : 'Dashboard'}</a>` : `<a class="btn btn-ghost btn-sm hide-m" href="${ROOT}login.html">${ic('log-in')} Login</a>`}
      <a class="btn btn-primary btn-sm" href="${ROOT}booking.html">Book Now</a><button class="icon-btn menu-toggle" aria-label="Menu" id="mt">${ic('menu')}</button></div></div>`;
    document.body.prepend(hdr);
    $('#mt').onclick = () => $('#nav').classList.toggle('open');
    $$('#nav a').forEach(a => a.addEventListener('click', () => $('#nav').classList.remove('open')));

    const f = document.createElement('footer'); f.className = 'site-footer'; f.id = 'contact';
    f.innerHTML = `<div class="container"><div class="footer-grid">
      <div>${logoHTML(ROOT + 'index.html')}<p style="margin-top:14px;max-width:320px">Professional bathroom cleaning for apartment communities. Verified experts, transparent pricing, photo-proof results.</p>
        <div class="socials"><a href="#" aria-label="Instagram">${ic('instagram')}</a><a href="#" aria-label="Facebook">${ic('facebook')}</a><a href="#" aria-label="Twitter">${ic('twitter')}</a><a href="#" aria-label="LinkedIn">${ic('linkedin')}</a><a href="#" aria-label="YouTube">${ic('youtube')}</a></div></div>
      <div><h4>Company</h4><a href="${ROOT}services.html">Services</a><a href="${ROOT}index.html#partner">Apartment partnerships</a><a href="${ROOT}index.html#reviews">Reviews</a><a href="${ROOT}index.html#faq">FAQ</a></div>
      <div><h4>Account</h4><a href="${ROOT}login.html?role=customer&mode=register">Customer sign up</a><a href="${ROOT}login.html?role=customer">Customer login</a><a href="${ROOT}login.html?role=employee">Employee login</a></div>
      <div><h4>Contact</h4><div class="contact-line">${ic('phone')} +91 98400 00000</div><div class="contact-line">${ic('mail')} hello@sparkbath.demo</div><div class="contact-line">${ic('map-pin')} Chennai, Tamil Nadu</div><div class="contact-line">${ic('clock')} Mon–Sun, 8 AM – 8 PM</div></div>
    </div><div class="footer-bottom"><span>© ${new Date().getFullYear()} SparkBath (temporary brand name). Demo prototype – not a real service.</span><span>Prices shown are demo pricing.</span></div></div>`;
    document.body.appendChild(f);
    icons();
  }

  function reveal() {
    const els = $$('.reveal'); if (!('IntersectionObserver' in window)) return els.forEach(e => e.classList.add('in'));
    const io = new IntersectionObserver(es => es.forEach(x => { if (x.isIntersecting) { x.target.classList.add('in'); io.unobserve(x.target); } }), { threshold: .12 });
    els.forEach(e => io.observe(e));
  }

  function setBtnLoading(btn, on) { btn.classList.toggle('is-loading', on); btn.disabled = on; }

  // inline field validation helper
  function validate(form, rules) {
    let ok = true, first = null;
    Object.keys(rules).forEach(name => {
      const el = form.elements[name]; if (!el) return;
      const wrap = el.closest('.field'); const v = (el.value || '').trim(); const r = rules[name]; let msg = '';
      if (r.required && !v) msg = 'This field is required';
      else if (v && r.pattern && !r.pattern.test(v)) msg = r.msg || 'Invalid value';
      else if (v && r.min != null && +v < r.min) msg = `Minimum ${r.min}`;
      if (wrap) { wrap.classList.toggle('invalid', !!msg); const er = $('.err', wrap); if (er) er.textContent = msg; }
      if (msg) { ok = false; first = first || el; }
    });
    if (first) first.focus();
    return ok;
  }

  window.UI = { $, $$, esc, ic, icons, initials, fmtDate, fmtShort, fmtDT, ago, slotLabel, svcName, toast, modal, confirm: confirmBox, badge, stars, starInput, empty, skeleton, readImage, mountPublic, bell, logoHTML, validate, setBtnLoading, reveal, ROOT };
  window.Auth = Auth;
  window.addEventListener('DOMContentLoaded', () => { icons(); });
})();
