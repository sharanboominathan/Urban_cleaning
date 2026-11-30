/* ==========================================================================
   admin.js - admin shell + all admin pages (one file, page picked by data-page)
   ========================================================================== */
(function () {
  if (!Auth.require('admin')) return;
  const { $, $$, esc, ic, icons, fmtDate, fmtShort, slotLabel, svcName } = UI;
  const P = Pricing, inr = P.inr;
  const page = document.body.dataset.page;
  const db = () => Store.db;
  const NAV = [['dashboard', 'Overview', 'layout-dashboard'], ['bookings', 'Bookings', 'calendar-check'], ['customers', 'Customers', 'users'], ['employees', 'Employees', 'hard-hat'], ['apartments', 'Apartments / Societies', 'building-2'], ['pricing', 'Pricing Management', 'indian-rupee'], ['contracts', 'Contracts', 'file-signature'], ['reviews', 'Reviews', 'star'], ['reports', 'Reports', 'bar-chart-3'], ['settings', 'Settings', 'settings']];
  const TITLES = { dashboard: ['Overview', 'Operations at a glance'], bookings: ['Bookings', 'Approve, assign and track every request'], customers: ['Customers', 'Residents who have booked'], employees: ['Employees', 'Cleaning professionals & availability'], apartments: ['Apartments / Societies', 'Communities, blocks and contracts'], pricing: ['Pricing Management', 'Every customer price comes from here'], contracts: ['Contracts & Enquiries', 'Society contracts and partnership leads'], reviews: ['Reviews', 'Customer satisfaction'], reports: ['Reports', 'Revenue and performance'], settings: ['Settings', 'Demo data and utilities'] };

  // ---- shell ----------------------------------------------------------------
  function shell() {
    const pend = db().bookings.filter(b => b.status === 'pending').length;
    $('#app').innerHTML = `<div class="shell"><aside class="sidebar" id="sb">${UI.logoHTML('../index.html')}
      <div class="side-label">Admin</div>${NAV.map(n => `<a class="side-link ${n[0] === page ? 'active' : ''}" href="${n[0]}.html">${ic(n[2])}${n[1]}${n[0] === 'bookings' && pend ? `<span class="cnt">${pend}</span>` : ''}</a>`).join('')}
      <div class="side-foot"><b style="color:#fff">Varun</b><div>Administrator</div><a href="../index.html" style="display:block;margin-top:8px;color:#5eead4">← View website</a></div></aside>
      <div class="scrim" id="scrim"></div>
      <div class="main"><header class="topbar"><div class="row" style="flex-wrap:nowrap"><button class="icon-btn side-toggle" id="sbT" aria-label="Menu">${ic('menu')}</button><div><h1>${TITLES[page][0]}</h1><div class="sub">${TITLES[page][1]}</div></div></div>
        <div class="row" style="flex-wrap:nowrap"><span id="bellHost"></span><div class="user-chip"><div class="avatar">VA</div><span>Varun</span></div><button class="icon-btn" id="lo" aria-label="Log out" title="Log out">${ic('log-out')}</button></div></header>
        <div class="content" id="content">${UI.skeleton(3, 110)}</div></div></div>`;
    $('#sbT').onclick = () => { $('#sb').classList.toggle('open'); $('#scrim').classList.toggle('open'); };
    $('#scrim').onclick = () => { $('#sb').classList.remove('open'); $('#scrim').classList.remove('open'); };
    $('#lo').onclick = () => Auth.logout();
    UI.bell($('#bellHost'));
    icons();
  }

  // ---- shared helpers -------------------------------------------------------
  const statCard = (icon, label, val, style) => `<div class="card stat"><div class="si" style="${style}">${ic(icon)}</div><div><b>${val}</b><span>${label}</span></div></div>`;
  const C = { teal: 'background:var(--mint);color:var(--teal-700)', blue: 'background:var(--blue-bg);color:#1d4fb8', amber: 'background:var(--amber-bg);color:#a56a00', violet: 'background:var(--violet-bg);color:#5a3fd6', green: 'background:var(--green-bg);color:#11743a', red: 'background:var(--red-bg);color:#c0292e', navy: 'background:#e7edf5;color:var(--navy)' };
  const revenueOf = (list) => list.filter(b => b.status === 'completed').reduce((a, b) => a + (+b.total || 0), 0);
  const emptyRow = (cols, msg) => `<tr><td colspan="${cols}">${UI.empty('inbox', 'Nothing here', msg)}</td></tr>`;
  const empName = (id) => id ? (Store.employee(id) || {}).name || '—' : '—';
  const dur = (b) => { const m = Store.durationMins(b); return `${Math.floor(m / 60)}h ${m % 60}m`; };
  function download(name, text, type = 'text/csv') { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click(); URL.revokeObjectURL(a.href); }
  const csv = (rows) => rows.map(r => r.map(c => `"${String(c == null ? '' : c).replace(/"/g, '""')}"`).join(',')).join('\n');

  // ==========================================================================
  // BOOKING ACTIONS (shared by dashboard + bookings page)
  // ==========================================================================
  const A = {
    approve(b, done) {
      if (b.status !== 'pending') return UI.toast('Only pending bookings can be approved.', 'error');
      Store.setStatus(b, 'approved', 'Admin');
      Store.notify('customer', b.customerId, 'Booking approved', `${b.id} is approved. We're assigning a cleaner now.`, b.id, 'check-circle-2');
      Store.save(); UI.toast(`${b.id} approved.`); done && done();
      A.assign(b, done);
    },
    reject(b, done) {
      UI.modal({ title: 'Reject booking ' + b.id, html: `<div class="field"><label>Reason (shown to customer)</label><textarea class="textarea" id="rr" placeholder="e.g. Society not yet serviceable"></textarea></div>`,
        footer: [{ label: 'Cancel' }, { label: 'Reject booking', cls: 'btn-danger', onClick: (c) => { const r = $('#rr').value.trim(); if (!r) return UI.toast('Please enter a reason.', 'error');
          b.rejectReason = r; Store.setStatus(b, 'rejected', 'Admin', r); Store.notify('customer', b.customerId, 'Booking rejected', `${b.id} could not be accepted: ${r}`, b.id, 'x-circle'); Store.save(); c(); UI.toast('Booking rejected.', 'warn'); done && done(); } }] });
    },
    assign(b, done) {
      if (!['approved', 'assigned'].includes(b.status)) return UI.toast('Approve the booking first.', 'error');
      if (b.status === 'assigned' && b.acceptedAt) return UI.toast('The employee already accepted this job.', 'warn');
      const mins = Store.durationMins(b);
      const rows = db().employees.map(e => {
        const s = Store.empStats(e.id), conf = Store.conflict(e.id, b.date, b.slot, mins, b.id), off = e.duty !== 'on' || e.blocked;
        const blocked = conf || off; const why = e.blocked ? 'Blocked' : off ? 'Off duty' : conf ? `Busy · ${conf.id} (${slotLabel(conf.slot)})` : 'Available';
        return `<div class="emp-card ${blocked ? 'busy' : ''}"><div class="avatar">${UI.initials(e.name)}</div><div style="flex:1;min-width:0"><b>${esc(e.name)}</b>${b.employeeId === e.id ? ' <span class="pill ok">current</span>' : ''}<div class="text-xs muted">${e.phone} · ${e.area}</div><div class="row" style="gap:8px;margin-top:4px">${UI.stars(s.rating || 5, 13)}<span class="text-xs">${s.rating ? s.rating.toFixed(1) : 'New'}</span><span class="pill">${s.completed} jobs</span><span class="pill ${blocked ? 'no' : 'ok'}">${why}</span></div></div>
          <button class="btn btn-primary btn-sm" data-as="${e.id}" ${blocked ? 'disabled' : ''}>Assign</button></div>`;
      }).join('');
      const m = UI.modal({ title: `Assign employee · ${b.id}`, html: `<div class="note info" style="margin-bottom:14px"><i data-lucide="calendar-clock"></i><div>${fmtDate(b.date)} · ${slotLabel(b.slot)} · est. ${dur(b)}<br>${esc(b.society)}, ${esc(b.block)}</div></div><div class="grid" style="gap:10px">${rows}</div>` });
      $$('[data-as]', m.el).forEach(btn => btn.onclick = () => {
        const e = Store.employee(btn.dataset.as);
        if (Store.conflict(e.id, b.date, b.slot, mins, b.id)) return UI.toast('That employee has an overlapping job.', 'error');
        b.employeeId = e.id; b.acceptedAt = null; Store.setStatus(b, 'assigned', 'Admin', e.name);
        Store.notify('employee', e.id, 'New job assigned', `${b.id} · ${b.society}, ${b.block} · ${fmtShort(b.date)} ${slotLabel(b.slot)}`, b.id, 'briefcase');
        Store.notify('customer', b.customerId, 'Employee assigned', `${e.name} will clean your bathroom${b.bathrooms > 1 ? 's' : ''} on ${fmtShort(b.date)}, ${slotLabel(b.slot)}.`, b.id, 'user-check');
        Store.save(); m.close(); UI.toast(`${e.name} assigned to ${b.id}.`); done && done();
      });
    },
    reschedule(b, done) {
      if (!['pending', 'approved', 'assigned'].includes(b.status)) return UI.toast('Only bookings that have not started can be rescheduled.', 'error');
      const m = UI.modal({ title: 'Reschedule ' + b.id, html: `<div class="field"><label>New date</label><input type="date" class="input" id="rd" min="${Store.iso(new Date())}" value="${b.date}"></div>
        <div class="field"><label>Time slot</label><select class="select" id="rs">${Store.SLOTS.map(s => `<option value="${s.id}" ${s.id === b.slot ? 'selected' : ''}>${s.period} · ${s.label}</option>`).join('')}</select></div>`,
        footer: [{ label: 'Cancel' }, { label: 'Save new time', cls: 'btn-primary', onClick: (c) => {
          const d = $('#rd').value, s = $('#rs').value;
          if (!d || d < Store.iso(new Date())) return UI.toast('Choose today or a future date.', 'error');
          if (b.employeeId) { const x = Store.conflict(b.employeeId, d, s, Store.durationMins(b), b.id); if (x) return UI.toast(`${empName(b.employeeId)} is already busy then (${x.id}). Choose another time or reassign.`, 'error'); }
          b.date = d; b.slot = s; Store.log(b, b.status, 'Admin', `Rescheduled to ${d} ${slotLabel(s)}`);
          Store.notify('customer', b.customerId, 'Booking rescheduled', `${b.id} is now on ${fmtShort(d)}, ${slotLabel(s)}.`, b.id, 'calendar-clock');
          if (b.employeeId) Store.notify('employee', b.employeeId, 'Job rescheduled', `${b.id} moved to ${fmtShort(d)}, ${slotLabel(s)}.`, b.id, 'calendar-clock');
          Store.save(); c(); UI.toast('Booking rescheduled.'); done && done(); } }] });
    },
    async cancel(b, done) {
      if (['completed', 'cancelled', 'rejected', 'inprogress'].includes(b.status)) return UI.toast('This booking can no longer be cancelled.', 'error');
      if (!await UI.confirm(`Cancel booking <b>${b.id}</b> for ${esc(b.customer.name)}?`, { title: 'Cancel booking', ok: 'Cancel booking', cls: 'btn-danger' })) return;
      Store.setStatus(b, 'cancelled', 'Admin', 'Cancelled by admin');
      Store.notify('customer', b.customerId, 'Booking cancelled', `${b.id} was cancelled by our team.`, b.id, 'x-circle');
      if (b.employeeId) Store.notify('employee', b.employeeId, 'Job cancelled', `${b.id} was cancelled.`, b.id, 'x-circle');
      Store.save(); UI.toast('Booking cancelled.', 'warn'); done && done();
    },
    async complete(b, done) {
      if (!['ontheway', 'inprogress'].includes(b.status)) return UI.toast('Only jobs that are on the way or in progress can be completed by admin.', 'error');
      const noPhotos = !(b.before.length && b.after.length);
      if (!await UI.confirm(noPhotos ? `<b>No before/after photos</b> have been uploaded for ${b.id}. Mark completed anyway (admin override)?` : `Mark <b>${b.id}</b> as completed?`, { title: 'Mark completed', ok: 'Mark completed', cls: 'btn-success' })) return;
      b.completedAt = new Date().toISOString(); Store.setStatus(b, 'completed', 'Admin', noPhotos ? 'Admin override – no photos' : '');
      Store.notify('customer', b.customerId, 'Service completed', `${b.id} is complete. Please confirm and rate your experience.`, b.id, 'badge-check');
      Store.save(); UI.toast('Marked as completed.'); done && done();
    },
    view(b, done) {
      const emp = b.employeeId && Store.employee(b.employeeId), rv = b.reviewId && db().reviews.find(r => r.id === b.reviewId);
      const price = (b.price && b.price.lines) ? b.price.lines.map(l => `<div><span>${esc(l.label)}</span><b>${l.amount < 0 ? '−' : ''}${inr(Math.abs(l.amount))}</b></div>`).join('') : '';
      UI.modal({ title: b.id, wide: true, html: `<div class="row between" style="margin-bottom:12px">${UI.badge(b.status)}<span class="text-sm muted">Created ${UI.fmtDT(b.createdAt)}</span></div>
        <div class="two-col" style="grid-template-columns:1fr 1fr;gap:16px">
          <div class="detail-list"><div><span>Customer</span><b>${esc(b.customer.name)}</b></div><div><span>Phone</span><b>${esc(b.customer.phone)}</b></div><div><span>Email</span><b>${esc(b.customer.email || '—')}</b></div><div><span>Society</span><b>${esc(b.society)}</b></div><div><span>Address</span><b>${esc(b.address)}</b></div><div><span>Block / Floor / Door</span><b>${esc(b.block)} / ${esc(b.floor)} / ${esc(b.door)}</b></div></div>
          <div class="detail-list"><div><span>Service</span><b>${esc(svcName(b.service))}${b.plan === 'monthly' ? ' (Monthly)' : ''}</b></div><div><span>Bathrooms</span><b>${b.bathrooms} · ${esc(b.condition)}</b></div><div><span>Date</span><b>${fmtDate(b.date)}</b></div><div><span>Slot</span><b>${slotLabel(b.slot)} · ${dur(b)}</b></div><div><span>Employee</span><b>${emp ? esc(emp.name) + ' · ' + emp.phone : '—'}</b></div><div><span>Total</span><b>${inr(b.total)}</b></div></div></div>
        ${b.instructions ? `<div class="note info" style="margin:12px 0"><i data-lucide="message-square"></i><div>${esc(b.instructions)}</div></div>` : ''}
        ${price ? `<h4 style="margin-top:14px">Price breakup</h4><div class="detail-list">${price}</div>` : ''}
        ${(b.before.length || b.after.length) ? `<div class="compare" style="margin:14px 0"><div><h4>Before</h4><div class="photos">${b.before.map(p => `<div class="ph"><img src="${p}" alt="before"></div>`).join('')}</div></div><div><h4>After</h4><div class="photos">${b.after.map(p => `<div class="ph"><img src="${p}" alt="after"></div>`).join('')}</div></div></div>` : ''}
        ${b.completionNotes ? `<p class="text-sm"><b>Completion notes:</b> ${esc(b.completionNotes)}</p>` : ''}
        ${rv ? `<div class="review-box" style="margin-top:12px"><div class="row between"><b>Customer review</b>${UI.stars(rv.overall)}</div><p class="text-sm" style="margin:6px 0">${esc(rv.text || '—')}</p><span class="text-xs muted">Quality ${rv.quality} · Behaviour ${rv.behaviour} · Punctuality ${rv.punctuality}</span></div>` : ''}
        <h4 style="margin-top:16px">Timeline</h4><div class="timeline">${b.history.map(h => `<div class="tl"><i>${ic('check')}</i><div><b>${esc((Store.STATUS[h.status] || {}).label || h.status)}</b><small>${UI.fmtDT(h.at)} · ${esc(h.by)}${h.note ? ' · ' + esc(h.note) : ''}</small></div></div>`).join('')}</div>` });
    }
  };
  function rowActions(b) {
    const btn = (a, icon, title, cls = '') => `<button class="icon-btn ${cls}" data-a="${a}" data-id="${b.id}" title="${title}" aria-label="${title}">${ic(icon)}</button>`;
    let h = btn('view', 'eye', 'View details');
    if (b.status === 'pending') h += btn('approve', 'check', 'Approve') + btn('reject', 'x', 'Reject', 'danger');
    if (['approved', 'assigned'].includes(b.status) && !(b.status === 'assigned' && b.acceptedAt)) h += btn('assign', 'user-plus', b.employeeId ? 'Reassign employee' : 'Assign employee');
    if (['pending', 'approved', 'assigned'].includes(b.status)) h += btn('reschedule', 'calendar-clock', 'Reschedule');
    if (['ontheway', 'inprogress'].includes(b.status)) h += btn('complete', 'flag', 'Mark completed');
    if (['pending', 'approved', 'assigned', 'ontheway'].includes(b.status)) h += btn('cancel', 'ban', 'Cancel booking', 'danger');
    if (b.reviewId) h += btn('review', 'star', 'View customer review');
    return `<div class="act">${h}</div>`;
  }
  function bindActions(root, refresh) {
    $$('[data-a]', root).forEach(el => el.onclick = () => {
      const b = Store.booking(el.dataset.id), a = el.dataset.a;
      if (a === 'review') return A.view(b);
      A[a](b, refresh);
    });
  }
  const bookingRow = (b, full) => `<tr><td class="id">${b.id}</td><td><div class="cell-2"><b>${esc(b.customer.name)}</b><small>${esc(b.customer.phone)}</small></div></td>
    <td><div class="cell-2"><b>${esc(b.society)}</b><small>${esc(b.block)} · ${esc(b.door)}</small></div></td><td>${esc(svcName(b.service))}${b.plan === 'monthly' ? ' <span class="pill warn">M</span>' : ''}</td><td>${b.bathrooms}</td>
    <td><div class="cell-2"><b>${fmtShort(b.date)}</b><small>${slotLabel(b.slot)}</small></div></td><td><b>${inr(b.total)}</b></td><td>${UI.badge(b.status)}</td><td>${esc(empName(b.employeeId))}</td>${full ? `<td>${rowActions(b)}</td>` : ''}</tr>`;

  // ==========================================================================
  // PAGES
  // ==========================================================================
  const Pages = {};

  Pages.dashboard = (el) => {
    const bs = db().bookings, by = (s) => bs.filter(b => b.status === s).length, pr = Store.platformRating();
    const assignedN = bs.filter(b => ['assigned', 'ontheway', 'inprogress'].includes(b.status)).length;
    // 7-day analytics
    const days = Array.from({ length: 7 }, (_, i) => Store.addDays(i - 6));
    const counts = days.map(d => bs.filter(b => (b.createdAt || '').slice(0, 10) === d).length);
    const max = Math.max(1, ...counts);
    const stCol = { pending: '#f5a524', approved: '#2f6fed', assigned: '#7a5af8', ontheway: '#18b3d4', inprogress: '#f08a24', completed: '#17a34a', rejected: '#e5484d', cancelled: '#9aa8b8' };
    const total = bs.length || 1; let acc = 0;
    const grad = Object.keys(stCol).map(k => { const n = by(k), a = acc / total * 100; acc += n; return `${stCol[k]} ${a}% ${acc / total * 100}%`; }).join(',');
    const soc = {}; bs.forEach(b => soc[b.society] = (soc[b.society] || 0) + 1);
    const socRows = Object.entries(soc).sort((a, b) => b[1] - a[1]).slice(0, 5);
    const today = Store.iso(new Date());

    el.innerHTML = `<div class="stat-grid">
      ${statCard('calendar-check', 'Total bookings', bs.length, C.navy)}${statCard('hourglass', 'Pending requests', by('pending'), C.amber)}${statCard('check-circle-2', 'Approved bookings', by('approved'), C.blue)}${statCard('user-check', 'Assigned / active', assignedN, C.violet)}
      ${statCard('badge-check', 'Completed services', by('completed'), C.green)}${statCard('x-circle', 'Cancelled / rejected', by('cancelled') + by('rejected'), C.red)}${statCard('indian-rupee', 'Total revenue', inr(revenueOf(bs)), C.teal)}${statCard('star', 'Average rating', pr.avg ? pr.avg.toFixed(1) + ' / 5' : '—', C.amber)}</div>
      <div class="two-col"><div class="card panel"><div class="panel-head"><h3>New bookings · last 7 days</h3><span class="pill">${counts.reduce((a, b) => a + b, 0)} requests</span></div>
        <div class="bars">${counts.map((c, i) => `<div class="col"><b>${c}</b><i style="height:${c / max * 100}%" title="${c} bookings"></i><span>${new Date(days[i] + 'T12:00:00').toLocaleDateString('en-IN', { weekday: 'short' })}</span></div>`).join('')}</div></div>
        <div class="card panel"><div class="panel-head"><h3>Status mix</h3></div><div class="donut-wrap"><div class="donut" data-c="${bs.length}" style="background:conic-gradient(${grad || '#e4ebf1 0 100%'})"></div>
          <div class="legend">${Object.keys(stCol).filter(k => by(k)).map(k => `<div><i style="background:${stCol[k]}"></i>${Store.STATUS[k].short} · ${by(k)}</div>`).join('')}</div></div></div></div>
      <div class="card panel"><div class="panel-head"><h3>Recent bookings</h3><a class="btn btn-outline btn-sm" href="bookings.html">View all</a></div><div class="table-wrap"><table class="tbl"><thead><tr><th>ID</th><th>Customer</th><th>Society</th><th>Service</th><th>Bath</th><th>When</th><th>Price</th><th>Status</th><th>Employee</th></tr></thead><tbody>${bs.slice().sort((a, b) => a.createdAt < b.createdAt ? 1 : -1).slice(0, 6).map(b => bookingRow(b, false)).join('') || emptyRow(9, 'No bookings yet.')}</tbody></table></div></div>
      <div class="two-col" style="grid-template-columns:1fr 1fr"><div class="card panel"><div class="panel-head"><h3>Employee availability · today</h3><a class="btn btn-ghost btn-sm" href="employees.html">Manage</a></div><div class="list">${db().employees.map(e => {
        const jobs = bs.filter(b => b.employeeId === e.id && b.date === today && ['assigned', 'ontheway', 'inprogress'].includes(b.status));
        const st = e.duty !== 'on' ? ['no', 'Off duty'] : jobs.some(j => ['ontheway', 'inprogress'].includes(j.status)) ? ['warn', 'On a job'] : ['ok', 'Available'];
        return `<div class="list-item"><div class="avatar">${UI.initials(e.name)}</div><div class="grow"><b>${esc(e.name)}</b><small>${jobs.length} job${jobs.length === 1 ? '' : 's'} today</small></div><span class="pill ${st[0]}">${st[1]}</span></div>`; }).join('')}</div></div>
        <div class="card panel"><div class="panel-head"><h3>Popular communities</h3></div><div class="list">${socRows.map(([n, c]) => `<div class="list-item"><div class="grow"><b>${esc(n)}</b><div class="bar" style="margin-top:6px"><i style="width:${c / socRows[0][1] * 100}%;background:var(--teal)"></i></div></div><b>${c}</b></div>`).join('') || UI.empty('building-2', 'No data', 'Bookings will appear here.')}</div></div></div>`;
  };

  Pages.bookings = (el) => {
    const f = { q: '', status: '', soc: '', from: '', to: '' };
    el.innerHTML = `<div class="card panel"><div class="toolbar"><div class="search">${ic('search')}<input class="input" id="q" placeholder="Search ID, name, phone, society, door…" aria-label="Search bookings"></div>
      <select class="select" id="fs"><option value="">All statuses</option>${Object.keys(Store.STATUS).map(k => `<option value="${k}">${Store.STATUS[k].short}</option>`).join('')}</select>
      <select class="select" id="fo"><option value="">All societies</option>${db().societies.map(s => `<option>${esc(s.name)}</option>`).join('')}</select>
      <input type="date" class="input" id="ff" title="From date" aria-label="From date"><input type="date" class="input" id="ft" title="To date" aria-label="To date">
      <button class="btn btn-outline btn-sm" id="exp">${ic('download')} CSV</button></div>
      <div class="table-wrap"><table class="tbl" style="min-width:1250px"><thead><tr><th>Booking ID</th><th>Customer</th><th>Apartment / Block / Door</th><th>Service</th><th>Bath</th><th>Date / Slot</th><th>Price</th><th>Status</th><th>Employee</th><th>Actions</th></tr></thead><tbody id="tb"></tbody></table></div><div class="pager"><span id="cnt"></span></div></div>`;
    let rows = [];
    const draw = () => {
      const q = f.q.toLowerCase();
      rows = db().bookings.filter(b => (!f.status || b.status === f.status) && (!f.soc || b.society === f.soc) && (!f.from || b.date >= f.from) && (!f.to || b.date <= f.to) &&
        (!q || [b.id, b.customer.name, b.customer.phone, b.society, b.door, b.block].join(' ').toLowerCase().includes(q))).sort((a, b) => a.createdAt < b.createdAt ? 1 : -1);
      $('#tb').innerHTML = rows.map(b => bookingRow(b, true)).join('') || emptyRow(10, 'No bookings match your filters.');
      $('#cnt').textContent = `${rows.length} of ${db().bookings.length} bookings`;
      icons(); bindActions($('#tb'), () => { shellRefreshBadge(); draw(); });
    };
    $('#q').oninput = e => { f.q = e.target.value; draw(); }; $('#fs').onchange = e => { f.status = e.target.value; draw(); }; $('#fo').onchange = e => { f.soc = e.target.value; draw(); };
    $('#ff').onchange = e => { f.from = e.target.value; draw(); }; $('#ft').onchange = e => { f.to = e.target.value; draw(); };
    $('#exp').onclick = () => download('sparkbath-bookings.csv', csv([['ID', 'Customer', 'Phone', 'Society', 'Block', 'Door', 'Service', 'Bathrooms', 'Date', 'Slot', 'Total', 'Status', 'Employee']].concat(rows.map(b => [b.id, b.customer.name, b.customer.phone, b.society, b.block, b.door, svcName(b.service), b.bathrooms, b.date, slotLabel(b.slot), b.total, b.status, empName(b.employeeId)]))));
    const qp = new URLSearchParams(location.search); if (qp.get('q')) { f.q = qp.get('q'); $('#q').value = f.q; }
    draw();
  };
  function shellRefreshBadge() { const c = $('.side-link[href="bookings.html"] .cnt'); const n = db().bookings.filter(b => b.status === 'pending').length; if (c) { c.textContent = n; c.style.display = n ? '' : 'none'; } }

  const ACTIVE_ST = ['pending', 'approved', 'assigned', 'ontheway', 'inprogress'];
  async function toggleBlock(u, label, redraw) {
    const to = !u.blocked;
    if (!await UI.confirm(`${to ? 'Block' : 'Unblock'} <b>${esc(u.name)}</b>? ${to ? `They will not be able to sign in${label === 'employee' ? ' or receive jobs' : ' or book'}.` : 'They will be able to sign in again.'}`, { title: `${to ? 'Block' : 'Unblock'} ${label}`, ok: to ? 'Block' : 'Unblock', cls: to ? 'btn-danger' : 'btn-primary' })) return;
    u.blocked = to; Store.save(); UI.toast(`${u.name} ${to ? 'blocked' : 'unblocked'}.`, to ? 'warn' : 'success'); redraw();
  }
  Pages.customers = (el) => {
    const rows = db().customers.map(c => { const bs = db().bookings.filter(b => b.customerId === c.id); const last = bs.slice().sort((a, b) => a.date < b.date ? 1 : -1)[0]; return { c, n: bs.length, spent: revenueOf(bs), last }; });
    el.innerHTML = `<div class="card panel"><div class="toolbar"><div class="search">${ic('search')}<input class="input" id="q" placeholder="Search customers…"></div><span class="pill">${rows.length} customers</span></div><div class="table-wrap"><table class="tbl"><thead><tr><th>Customer</th><th>Phone</th><th>Email</th><th>Society</th><th>Bookings</th><th>Spent</th><th>Last booking</th><th>Status</th><th>Actions</th></tr></thead><tbody id="tb"></tbody></table></div></div>`;
    let query = '';
    const draw = (q = query) => { query = q; const l = rows.filter(r => (r.c.name + r.c.phone + (r.c.email || '')).toLowerCase().includes(q.toLowerCase())); $('#tb').innerHTML = l.map(r => `<tr><td><div class="row" style="flex-wrap:nowrap"><div class="avatar">${UI.initials(r.c.name)}</div><b>${esc(r.c.name)}</b></div></td><td>${esc(r.c.phone)}</td><td>${esc(r.c.email || '—')}</td><td>${r.last ? esc(r.last.society) : '—'}</td><td>${r.n}</td><td>${inr(r.spent)}</td><td>${r.last ? fmtShort(r.last.date) : '—'}</td><td><span class="pill ${r.c.blocked ? 'no' : 'ok'}">${r.c.blocked ? 'Blocked' : 'Active'}</span></td><td><div class="act"><button class="icon-btn ${r.c.blocked ? '' : 'danger'}" data-blk="${r.c.id}" title="${r.c.blocked ? 'Unblock' : 'Block'} customer" aria-label="${r.c.blocked ? 'Unblock' : 'Block'} customer">${ic(r.c.blocked ? 'unlock' : 'ban')}</button><button class="icon-btn danger" data-del="${r.c.id}" title="Delete customer" aria-label="Delete customer">${ic('trash-2')}</button></div></td></tr>`).join('') || emptyRow(9, 'No customers found.'); icons();
      $$('[data-blk]').forEach(b => b.onclick = () => toggleBlock(Store.customer(b.dataset.blk), 'customer', () => draw()));
      $$('[data-del]').forEach(b => b.onclick = async () => {
        const c = Store.customer(b.dataset.del);
        if (db().bookings.some(x => x.customerId === c.id && ACTIVE_ST.includes(x.status))) return UI.toast('This customer has active bookings. Cancel them first, or block the customer instead.', 'error');
        if (!await UI.confirm(`Permanently delete <b>${esc(c.name)}</b>? Past bookings stay in records. This cannot be undone.`, { title: 'Delete customer', ok: 'Delete', cls: 'btn-danger' })) return;
        db().customers = db().customers.filter(x => x.id !== c.id); const i = rows.findIndex(r => r.c.id === c.id); if (i >= 0) rows.splice(i, 1);
        Store.save(); UI.toast('Customer deleted.'); draw();
      });
    };
    $('#q').oninput = e => draw(e.target.value); draw();
  };

  Pages.employees = (el) => {
    const draw = () => {
      el.innerHTML = `<div class="row between"><span class="muted text-sm">${db().employees.length} cleaning professionals</span><button class="btn btn-primary btn-sm" id="add">${ic('user-plus')} Add employee</button></div>
        <div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(300px,1fr))">${db().employees.map(e => { const s = Store.empStats(e.id); const today = db().bookings.filter(b => b.employeeId === e.id && b.date === Store.iso(new Date()) && ['assigned', 'ontheway', 'inprogress'].includes(b.status)).length;
          return `<div class="card panel"><div class="row" style="flex-wrap:nowrap"><div class="avatar" style="width:52px;height:52px">${UI.initials(e.name)}</div><div style="flex:1"><b style="font-size:1.05rem">${esc(e.name)}</b><div class="text-sm muted">${e.phone}</div><div class="text-xs muted">${esc(e.email)}</div></div><span class="pill ${e.blocked ? 'no' : e.duty === 'on' ? 'ok' : 'warn'}">${e.blocked ? 'Blocked' : e.duty === 'on' ? 'On duty' : 'Off duty'}</span></div>
            <div class="bk-meta" style="margin:14px 0"><div><span>Rating</span><b>${UI.stars(s.rating || 5, 14)} ${s.rating ? s.rating.toFixed(1) : 'New'}</b></div><div><span>Completed</span><b>${s.completed}</b></div><div><span>Today</span><b>${today} jobs</b></div><div><span>Area</span><b>${esc(e.area)}</b></div></div>
            <div class="row"><button class="btn btn-outline btn-sm" data-duty="${e.id}">${ic('power')} ${e.duty === 'on' ? 'Set off duty' : 'Set on duty'}</button><button class="btn btn-ghost btn-sm" data-edit="${e.id}">${ic('pencil')} Edit</button><button class="btn btn-outline btn-sm" data-blk="${e.id}">${ic(e.blocked ? 'unlock' : 'ban')} ${e.blocked ? 'Unblock' : 'Block'}</button><button class="btn btn-danger btn-sm" data-del="${e.id}">${ic('trash-2')} Delete</button></div></div>`; }).join('')}</div>`;
      icons();
      $$('[data-blk]').forEach(b => b.onclick = () => toggleBlock(Store.employee(b.dataset.blk), 'employee', draw));
      $$('[data-del]').forEach(b => b.onclick = async () => {
        const e = Store.employee(b.dataset.del);
        if (db().bookings.some(x => x.employeeId === e.id && ['approved', 'assigned', 'ontheway', 'inprogress'].includes(x.status))) return UI.toast('This employee has active jobs. Reassign them first, or block the employee instead.', 'error');
        if (!await UI.confirm(`Permanently delete <b>${esc(e.name)}</b>? Completed jobs and reviews stay in records. This cannot be undone.`, { title: 'Delete employee', ok: 'Delete', cls: 'btn-danger' })) return;
        db().employees = db().employees.filter(x => x.id !== e.id); Store.save(); UI.toast('Employee deleted.'); draw();
      });
      $('#add').onclick = () => form(); $$('[data-edit]').forEach(b => b.onclick = () => form(Store.employee(b.dataset.edit)));
      $$('[data-duty]').forEach(b => b.onclick = () => { const e = Store.employee(b.dataset.duty); e.duty = e.duty === 'on' ? 'off' : 'on'; Store.save(); draw(); UI.toast(`${e.name} is now ${e.duty === 'on' ? 'on' : 'off'} duty.`); });
    };
    function form(e) {
      const n = e || { name: '', phone: '', email: '', area: '', password: 'demo123', duty: 'on' };
      const m = UI.modal({ title: e ? 'Edit employee' : 'Add employee', html: `<form id="ef" novalidate><div class="form-grid"><div class="field"><label>Name *</label><input class="input" name="name" value="${esc(n.name)}"><span class="err"></span></div><div class="field"><label>Phone *</label><input class="input" name="phone" maxlength="10" value="${esc(n.phone)}"><span class="err"></span></div>
        <div class="field"><label>Email (login) *</label><input class="input" name="email" value="${esc(n.email)}"><span class="err"></span></div><div class="field"><label>Demo password *</label><input class="input" name="password" value="${esc(n.password)}"><span class="err"></span></div><div class="field full"><label>Service area</label><input class="input" name="area" value="${esc(n.area)}"></div></div></form>`,
        footer: [{ label: 'Cancel' }, { label: 'Save', cls: 'btn-primary', onClick: (c) => {
          const fm = $('#ef'); if (!UI.validate(fm, { name: { required: true }, phone: { required: true, pattern: /^[6-9]\d{9}$/, msg: '10-digit mobile' }, email: { required: true, pattern: /^[^@\s]+@[^@\s]+$/, msg: 'Invalid email' }, password: { required: true } })) return;
          const v = Object.fromEntries(new FormData(fm)); if (e) Object.assign(e, v); else db().employees.push(Object.assign({ id: Store.uid('emp'), joined: Store.iso(new Date()), duty: 'on' }, v));
          Store.save(); c(); UI.toast('Employee saved.'); draw(); } }] });
    }
    draw();
  };

  Pages.apartments = (el) => {
    const draw = () => {
      el.innerHTML = `<div class="row between"><span class="muted text-sm">${db().societies.length} societies</span><button class="btn btn-primary btn-sm" id="add">${ic('plus')} Add society</button></div>
        <div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(340px,1fr))">${db().societies.map(s => { const bs = db().bookings.filter(b => b.societyId === s.id || b.society === s.name);
          return `<div class="card panel"><div class="row between" style="flex-wrap:nowrap"><div><b style="font-size:1.1rem;font-family:var(--font-head)">${esc(s.name)}</b><div class="text-sm muted">${esc(s.address)}, ${esc(s.location)}</div></div><span class="pill ${s.status === 'Active' ? 'ok' : s.status === 'Upcoming' ? 'warn' : 'no'}">${s.status}</span></div>
          <div class="bk-meta" style="margin:14px 0"><div><span>Flats</span><b>${s.flats}</b></div><div><span>Blocks</span><b>${s.blocks.length}</b></div><div><span>Contract bathrooms</span><b>${s.contractBathrooms}</b></div><div><span>Discount</span><b>${s.discountPct}%</b></div><div><span>Contract</span><b>${s.contractType}</b></div><div><span>Bookings</span><b>${bs.length} · ${inr(revenueOf(bs))}</b></div></div>
          <div class="text-xs muted" style="margin-bottom:10px">${esc(s.blocks.join(' · '))}<br>${fmtShort(s.contractStart)} → ${fmtShort(s.contractEnd)} · ${esc(s.contactName)} · ${esc(s.contactPhone)}</div>
          <div class="row"><button class="btn btn-outline btn-sm" data-edit="${s.id}">${ic('pencil')} Edit</button><button class="btn btn-ghost btn-sm" data-act="${s.id}">${ic('activity')} Activity</button></div></div>`; }).join('')}</div>`;
      icons(); $('#add').onclick = () => form();
      $$('[data-edit]').forEach(b => b.onclick = () => form(Store.society(b.dataset.edit)));
      $$('[data-act]').forEach(b => b.onclick = () => { const s = Store.society(b.dataset.act); const bs = db().bookings.filter(x => x.societyId === s.id || x.society === s.name);
        UI.modal({ title: s.name + ' · activity', wide: true, html: `<div class="stat-grid" style="grid-template-columns:repeat(3,1fr);margin-bottom:14px">${statCard('calendar-check', 'Bookings', bs.length, C.navy)}${statCard('badge-check', 'Completed', bs.filter(x => x.status === 'completed').length, C.green)}${statCard('indian-rupee', 'Revenue', inr(revenueOf(bs)), C.teal)}</div>
          <div class="table-wrap"><table class="tbl"><thead><tr><th>ID</th><th>Customer</th><th>Service</th><th>Date</th><th>Status</th><th>Price</th></tr></thead><tbody>${bs.map(x => `<tr><td class="id">${x.id}</td><td>${esc(x.customer.name)} <small class="muted">${esc(x.block)} ${esc(x.door)}</small></td><td>${esc(svcName(x.service))}</td><td>${fmtShort(x.date)}</td><td>${UI.badge(x.status)}</td><td>${inr(x.total)}</td></tr>`).join('') || emptyRow(6, 'No bookings yet.')}</tbody></table></div>` }); });
    };
    function form(s) {
      const n = s || { name: '', address: '', location: '', blocks: [], flats: '', contractBathrooms: '', contactName: '', contactPhone: '', contactEmail: '', contractType: 'Yearly', contractStart: Store.iso(new Date()), contractEnd: Store.addDays(365), discountPct: 10, status: 'Active' };
      UI.modal({ title: s ? 'Edit society' : 'Add society', wide: true, html: `<form id="sf" novalidate><div class="form-grid">
        <div class="field"><label>Society name *</label><input class="input" name="name" value="${esc(n.name)}"><span class="err"></span></div><div class="field"><label>Location / City *</label><input class="input" name="location" value="${esc(n.location)}"><span class="err"></span></div>
        <div class="field full"><label>Address *</label><input class="input" name="address" value="${esc(n.address)}"><span class="err"></span></div><div class="field full"><label>Blocks / towers (comma separated) *</label><input class="input" name="blocks" value="${esc(n.blocks.join(', '))}" placeholder="Block A, Block B, Tower 1"><span class="err"></span></div>
        <div class="field"><label>Total flats *</label><input class="input" type="number" name="flats" value="${n.flats}"><span class="err"></span></div><div class="field"><label>Bathrooms under contract</label><input class="input" type="number" name="contractBathrooms" value="${n.contractBathrooms}"></div>
        <div class="field"><label>Association contact *</label><input class="input" name="contactName" value="${esc(n.contactName)}"><span class="err"></span></div><div class="field"><label>Contact phone *</label><input class="input" name="contactPhone" maxlength="10" value="${esc(n.contactPhone)}"><span class="err"></span></div>
        <div class="field full"><label>Contact email</label><input class="input" name="contactEmail" value="${esc(n.contactEmail)}"></div>
        <div class="field"><label>Contract type</label><select class="select" name="contractType"><option ${n.contractType === 'Monthly' ? 'selected' : ''}>Monthly</option><option ${n.contractType === 'Yearly' ? 'selected' : ''}>Yearly</option></select></div><div class="field"><label>Resident discount %</label><input class="input" type="number" min="0" max="50" name="discountPct" value="${n.discountPct}"></div>
        <div class="field"><label>Contract start</label><input class="input" type="date" name="contractStart" value="${n.contractStart}"></div><div class="field"><label>Contract end</label><input class="input" type="date" name="contractEnd" value="${n.contractEnd}"></div>
        <div class="field"><label>Status</label><select class="select" name="status">${['Active', 'Upcoming', 'Expired'].map(x => `<option ${n.status === x ? 'selected' : ''}>${x}</option>`).join('')}</select></div></div></form>`,
        footer: [{ label: 'Cancel' }, { label: 'Save society', cls: 'btn-primary', onClick: (c) => {
          const fm = $('#sf'); if (!UI.validate(fm, { name: { required: true }, location: { required: true }, address: { required: true }, blocks: { required: true }, flats: { required: true, min: 1 }, contactName: { required: true }, contactPhone: { required: true, pattern: /^\d{10}$/, msg: '10-digit phone' } })) return;
          const v = Object.fromEntries(new FormData(fm)); v.blocks = v.blocks.split(',').map(x => x.trim()).filter(Boolean); ['flats', 'contractBathrooms', 'discountPct'].forEach(k => v[k] = +v[k] || 0);
          if (v.contractEnd < v.contractStart) return UI.toast('Contract end must be after start.', 'error');
          if (s) Object.assign(s, v); else db().societies.push(Object.assign({ id: Store.uid('soc') }, v));
          Store.save(); c(); UI.toast('Society saved.'); draw(); } }] });
    }
    draw();
  };

  Pages.pricing = (el) => {
    const p = () => db().pricing;
    el.innerHTML = `<div class="note"><i data-lucide="flask-conical"></i><div><b>Demo pricing.</b> Changes save to LocalStorage and instantly update the homepage, services page and booking summary.</div></div>
      <div class="two-col" style="grid-template-columns:1.5fr 1fr;align-items:start"><div class="grid">
      <div class="card panel"><div class="panel-head"><h3>Bathroom packages (standard)</h3></div><div class="price-grid">${[1, 2, 3, 4].map(n => `<div class="field"><label>${n} bathroom${n > 1 ? 's' : ''} (₹)</label><input class="input" type="number" min="0" data-k="packages.${n}"></div>`).join('')}<div class="field"><label>Each extra bathroom 5+ (₹)</label><input class="input" type="number" min="0" data-k="extraBathroom"></div></div></div>
      <div class="card panel"><div class="panel-head"><h3>Per-bathroom service charge</h3><span class="text-xs muted">Added to package (negative = discount)</span></div><div class="price-grid">${Store.SERVICES.map(s => `<div class="field"><label>${esc(s.name.replace(' Bathroom', '').replace('Bathroom ', ''))}</label><input class="input" type="number" data-k="serviceAdd.${s.id}"></div>`).join('')}</div></div>
      <div class="card panel"><div class="panel-head"><h3>Additional charges</h3></div><div class="price-grid"><div class="field"><label>Moderate stains / bathroom</label><input class="input" type="number" data-k="conditionAdd.moderate"></div><div class="field"><label>Heavy stains / bathroom</label><input class="input" type="number" data-k="conditionAdd.heavy"></div><div class="field"><label>Weekend charge</label><input class="input" type="number" data-k="weekendCharge"></div></div></div>
      <div class="card panel"><div class="panel-head"><h3>Monthly &amp; recurring plan</h3></div><div class="price-grid"><div class="field"><label>Monthly price / bathroom (₹)</label><input class="input" type="number" data-k="monthly.perBathroom"></div><div class="field"><label>Visits per month</label><input class="input" type="number" data-k="monthly.visits"></div></div></div>
      <div class="card panel"><div class="panel-head"><h3>Apartment contract discounts</h3><a class="btn btn-ghost btn-sm" href="apartments.html">Edit in Apartments</a></div><div class="list">${db().societies.map(s => `<div class="list-item"><div class="grow"><b>${esc(s.name)}</b><small>${s.contractType} · ${s.status}</small></div><div style="width:110px"><input class="input" type="number" min="0" max="50" value="${s.discountPct}" data-soc="${s.id}" aria-label="Discount for ${esc(s.name)}"></div><span class="muted">%</span></div>`).join('')}</div></div>
      <div class="card panel"><div class="panel-head"><h3>Promotional offers</h3><button class="btn btn-outline btn-sm" id="addPromo">${ic('plus')} Add promo</button></div><div class="field"><label>Homepage offer banner text</label><input class="input" data-k="offerBanner"></div><div id="promos"></div></div>
      <div class="row"><button class="btn btn-primary" id="save">${ic('save')} Save pricing</button><button class="btn btn-outline" id="rst">Reset to demo defaults</button></div></div>
      <div class="card panel live-preview"><h3>Live price check</h3><p class="text-sm muted">Uses the values above (saved on <b>Save</b>).</p>
        <div class="field"><label>Service</label><select class="select" id="pvS">${Store.SERVICES.map(s => `<option value="${s.id}">${esc(s.name)}</option>`).join('')}</select></div>
        <div class="form-grid"><div class="field"><label>Bathrooms</label><select class="select" id="pvB">${[1, 2, 3, 4, 5, 6].map(n => `<option>${n}</option>`).join('')}</select></div><div class="field"><label>Condition</label><select class="select" id="pvC"><option value="normal">Normal</option><option value="moderate">Moderate</option><option value="heavy">Heavy</option></select></div></div>
        <div class="field"><label>Society</label><select class="select" id="pvSoc"><option value="">Individual (no contract)</option>${db().societies.map(s => `<option value="${s.id}">${esc(s.name)}</option>`).join('')}</select></div><div id="pvOut"></div></div></div>`;
    const get = (path) => path.split('.').reduce((o, k) => o && o[k], p());
    const set = (path, v) => { const ks = path.split('.'); const last = ks.pop(); const o = ks.reduce((o, k) => o[k], p()); o[last] = v; };
    $$('[data-k]').forEach(i => { i.value = get(i.dataset.k) == null ? '' : get(i.dataset.k); i.oninput = () => { set(i.dataset.k, i.type === 'number' ? +i.value : i.value); preview(); }; });
    $$('[data-soc]').forEach(i => i.oninput = () => { Store.society(i.dataset.soc).discountPct = +i.value || 0; preview(); });
    const promos = () => { $('#promos').innerHTML = p().promos.map((pr, i) => `<div class="list-item"><input class="input" style="width:130px;text-transform:uppercase" value="${esc(pr.code)}" data-pc="${i}" aria-label="Promo code"><select class="select" style="width:auto" data-pt="${i}"><option value="pct" ${pr.type === 'pct' ? 'selected' : ''}>% off</option><option value="flat" ${pr.type === 'flat' ? 'selected' : ''}>₹ off</option></select><input class="input" type="number" style="width:90px" value="${pr.value}" data-pv="${i}" aria-label="Value"><label class="row text-sm" style="gap:6px"><input type="checkbox" data-pa="${i}" ${pr.active ? 'checked' : ''}>Active</label><button class="icon-btn danger" data-pd="${i}" aria-label="Delete promo">${ic('trash-2')}</button></div>`).join('') || '<p class="text-sm muted">No promo codes.</p>';
      icons(); $$('[data-pc]').forEach(i => i.oninput = () => p().promos[i.dataset.pc].code = i.value.toUpperCase()); $$('[data-pt]').forEach(i => i.onchange = () => { p().promos[i.dataset.pt].type = i.value; preview(); }); $$('[data-pv]').forEach(i => i.oninput = () => { p().promos[i.dataset.pv].value = +i.value; preview(); }); $$('[data-pa]').forEach(i => i.onchange = () => p().promos[i.dataset.pa].active = i.checked); $$('[data-pd]').forEach(i => i.onclick = () => { p().promos.splice(i.dataset.pd, 1); promos(); }); };
    $('#addPromo').onclick = () => { p().promos.push({ code: 'NEWCODE', type: 'pct', value: 5, active: true, desc: '' }); promos(); };
    function preview() { const r = P.calc({ service: $('#pvS').value, bathrooms: +$('#pvB').value, condition: $('#pvC').value, societyId: $('#pvSoc').value }); $('#pvOut').innerHTML = r.lines.map(l => `<div class="sum-line ${l.type === 'disc' ? 'disc' : ''}"><span>${esc(l.label)}</span><b>${l.amount < 0 ? '−' : ''}${inr(Math.abs(l.amount))}</b></div>`).join('') + `<div class="sum-total"><span>Total</span><span>${inr(r.total)}</span></div>`; }
    ['pvS', 'pvB', 'pvC', 'pvSoc'].forEach(id => $('#' + id).onchange = preview);
    $('#save').onclick = () => { if (p().promos.some(x => !x.code.trim())) return UI.toast('Promo codes cannot be empty.', 'error'); Store.save(); UI.toast('Pricing saved. Customer-facing prices updated.'); };
    $('#rst').onclick = async () => { if (await UI.confirm('Reset all prices to the demo defaults?', { ok: 'Reset' })) { db().pricing = JSON.parse(JSON.stringify(Store.defaultPricing)); Store.save(); location.reload(); } };
    promos(); preview(); icons();
  };

  Pages.contracts = (el) => {
    let tab = 'contracts';
    const draw = () => {
      const enq = db().enquiries;
      el.innerHTML = `<div class="tabs"><button class="tab ${tab === 'contracts' ? 'on' : ''}" data-t="contracts">Contracts</button><button class="tab ${tab === 'enq' ? 'on' : ''}" data-t="enq">Partnership enquiries${enq.filter(e => e.status === 'New').length ? `<span class="n">${enq.filter(e => e.status === 'New').length}</span>` : ''}</button></div>`;
      if (tab === 'contracts') {
        el.innerHTML += `<div class="card panel"><div class="table-wrap"><table class="tbl"><thead><tr><th>Society</th><th>Type</th><th>Period</th><th>Days left</th><th>Discount</th><th>Bathrooms</th><th>Status</th><th>Activity</th></tr></thead><tbody>${db().societies.map(s => { const left = Math.ceil((new Date(s.contractEnd) - new Date()) / 864e5); const n = db().bookings.filter(b => b.societyId === s.id).length;
          return `<tr><td><b>${esc(s.name)}</b><div class="text-xs muted">${esc(s.contactName)} · ${esc(s.contactPhone)}</div></td><td>${s.contractType}</td><td>${fmtShort(s.contractStart)} → ${fmtShort(s.contractEnd)}</td><td>${left < 0 ? '<span class="pill no">Expired</span>' : `<span class="pill ${left < 30 ? 'warn' : 'ok'}">${left} d</span>`}</td><td>${s.discountPct}%</td><td>${s.contractBathrooms}</td><td><span class="pill ${s.status === 'Active' ? 'ok' : s.status === 'Upcoming' ? 'warn' : 'no'}">${s.status}</span></td><td>${n} bookings</td></tr>`; }).join('')}</tbody></table></div><p class="text-xs muted" style="margin:12px 0 0">Edit contract dates and pricing in <a href="apartments.html" style="color:var(--teal-700);font-weight:600">Apartments / Societies</a>.</p></div>`;
      } else {
        el.innerHTML += `<div class="card panel"><div class="table-wrap"><table class="tbl"><thead><tr><th>Society</th><th>Location</th><th>Blocks / Flats</th><th>Contact</th><th>Residents</th><th>Received</th><th>Status</th><th></th></tr></thead><tbody>${enq.map(e => `<tr><td><b>${esc(e.society)}</b></td><td>${esc(e.location)}</td><td>${e.blocks} / ${e.flats}</td><td><div class="cell-2"><b>${esc(e.contact)}</b><small>${esc(e.phone)} · ${esc(e.email)}</small></div></td><td>${e.residents}</td><td>${fmtShort(e.at)}</td><td><select class="select" data-st="${e.id}" style="padding:6px 8px;width:auto">${['New', 'Contacted', 'Converted', 'Declined'].map(s => `<option ${e.status === s ? 'selected' : ''}>${s}</option>`).join('')}</select></td><td><div class="act"><button class="icon-btn" data-conv="${e.id}" title="Create society from enquiry">${ic('building-2')}</button><button class="icon-btn danger" data-del="${e.id}" title="Delete">${ic('trash-2')}</button></div></td></tr>`).join('') || emptyRow(8, 'No partnership enquiries yet. Submissions from the homepage appear here.')}</tbody></table></div></div>`;
      }
      icons();
      $$('.tab', el).forEach(b => b.onclick = () => { tab = b.dataset.t; draw(); });
      $$('[data-st]').forEach(s => s.onchange = () => { enq.find(e => e.id === s.dataset.st).status = s.value; Store.save(); UI.toast('Enquiry updated.'); draw(); });
      $$('[data-del]').forEach(b => b.onclick = async () => { if (await UI.confirm('Delete this enquiry?', { ok: 'Delete', cls: 'btn-danger' })) { db().enquiries = db().enquiries.filter(e => e.id !== b.dataset.del); Store.save(); draw(); } });
      $$('[data-conv]').forEach(b => b.onclick = () => { const e = enq.find(x => x.id === b.dataset.conv);
        db().societies.push({ id: Store.uid('soc'), name: e.society, address: e.location, location: e.location, blocks: Array.from({ length: e.blocks }, (_, i) => 'Block ' + String.fromCharCode(65 + i)), flats: e.flats, contractBathrooms: e.flats * 2, contactName: e.contact, contactPhone: e.phone, contactEmail: e.email, contractType: 'Yearly', contractStart: Store.iso(new Date()), contractEnd: Store.addDays(365), discountPct: 10, status: 'Upcoming' });
        e.status = 'Converted'; Store.save(); UI.toast('Society created (Upcoming). Finish contract details in Apartments.'); draw(); });
    };
    draw();
  };

  Pages.reviews = (el) => {
    const rs = db().reviews, pr = Store.platformRating(); let filter = 0;
    const avg = (k) => rs.length ? (rs.reduce((a, r) => a + (r[k] || 0), 0) / rs.length).toFixed(1) : '—';
    const draw = () => {
      const list = rs.filter(r => !filter || r.overall === filter).sort((a, b) => a.at < b.at ? 1 : -1);
      $('#rl').innerHTML = list.map(r => `<div class="card panel"><div class="row between"><div class="row" style="flex-wrap:nowrap"><div class="avatar">${UI.initials(r.name)}</div><div><b>${esc(r.name)}</b><div class="text-xs muted">${esc(r.society || '')} · ${fmtShort(r.at)}</div></div></div>${UI.stars(r.overall)}</div><p style="margin:10px 0">${esc(r.text || '—')}</p><div class="row text-xs muted"><span class="pill">Quality ${r.quality}</span><span class="pill">Behaviour ${r.behaviour}</span><span class="pill">Punctuality ${r.punctuality}</span><span class="pill">Cleaner: ${esc(empName(r.employeeId))}</span>${r.bookingId !== 'seed' ? `<a class="pill" href="bookings.html?q=${r.bookingId}">${r.bookingId}</a>` : ''}</div></div>`).join('') || UI.empty('star', 'No reviews', 'Reviews appear after customers rate completed services.');
    };
    el.innerHTML = `<div class="stat-grid">${statCard('star', 'Platform rating', pr.avg ? pr.avg.toFixed(2) : '—', C.amber)}${statCard('sparkles', 'Cleaning quality', avg('quality'), C.teal)}${statCard('smile', 'Employee behaviour', avg('behaviour'), C.violet)}${statCard('timer', 'Punctuality', avg('punctuality'), C.blue)}</div>
      <div class="two-col"><div class="grid" style="gap:14px"><div class="tabs">${[0, 5, 4, 3, 2, 1].map(n => `<button class="tab ${n === 0 ? 'on' : ''}" data-f="${n}">${n ? n + '★' : 'All'}</button>`).join('')}</div><div id="rl" class="grid" style="gap:14px"></div></div>
      <div class="card panel" style="align-self:start"><h3>Employee ratings</h3><div class="list">${db().employees.map(e => ({ e, s: Store.empStats(e.id) })).sort((a, b) => b.s.rating - a.s.rating).map(({ e, s }) => `<div class="list-item"><div class="avatar">${UI.initials(e.name)}</div><div class="grow"><b>${esc(e.name)}</b><small>${s.reviews} reviews · ${s.completed} jobs</small></div><div>${UI.stars(s.rating, 13)}<div class="text-xs" style="text-align:right">${s.rating ? s.rating.toFixed(1) : '—'}</div></div></div>`).join('')}</div></div></div>`;
    $$('[data-f]').forEach(b => b.onclick = () => { filter = +b.dataset.f; $$('[data-f]').forEach(x => x.classList.toggle('on', x === b)); draw(); });
    draw();
  };

  Pages.reports = (el) => {
    const bs = db().bookings, done = bs.filter(b => b.status === 'completed');
    const group = (key) => { const m = {}; done.forEach(b => { const k = key(b); m[k] = m[k] || { n: 0, r: 0 }; m[k].n++; m[k].r += +b.total; }); return Object.entries(m).sort((a, b) => b[1].r - a[1].r); };
    const block = (title, rows) => { const mx = Math.max(1, ...rows.map(r => r[1].r)); return `<div class="card panel"><div class="panel-head"><h3>${title}</h3></div><div class="list">${rows.map(([k, v]) => `<div class="list-item"><div class="grow"><b>${esc(k)}</b><div class="bar" style="margin-top:6px"><i style="width:${v.r / mx * 100}%;background:var(--teal)"></i></div></div><div style="text-align:right"><b>${inr(v.r)}</b><small>${v.n} jobs</small></div></div>`).join('') || '<p class="muted text-sm">No completed jobs yet.</p>'}</div></div>`; };
    const conv = bs.length ? Math.round(done.length / bs.length * 100) : 0;
    el.innerHTML = `<div class="stat-grid">${statCard('indian-rupee', 'Revenue (completed)', inr(revenueOf(bs)), C.teal)}${statCard('receipt', 'Avg. booking value', inr(done.length ? revenueOf(bs) / done.length : 0), C.blue)}${statCard('percent', 'Completion rate', conv + '%', C.green)}${statCard('x-circle', 'Cancellation rate', (bs.length ? Math.round(bs.filter(b => b.status === 'cancelled').length / bs.length * 100) : 0) + '%', C.red)}</div>
      <div class="three-col">${block('Revenue by service', group(b => svcName(b.service)))}${block('Revenue by society', group(b => b.society))}${block('Revenue by employee', group(b => empName(b.employeeId)))}</div>
      <div class="card panel"><div class="panel-head"><h3>Exports</h3></div><div class="row"><button class="btn btn-outline" id="e1">${ic('download')} Bookings CSV</button><button class="btn btn-outline" id="e2">${ic('download')} Reviews CSV</button></div></div>`;
    $('#e1').onclick = () => download('bookings.csv', csv([['ID', 'Customer', 'Society', 'Service', 'Bathrooms', 'Date', 'Status', 'Total']].concat(bs.map(b => [b.id, b.customer.name, b.society, svcName(b.service), b.bathrooms, b.date, b.status, b.total]))));
    $('#e2').onclick = () => download('reviews.csv', csv([['Date', 'Name', 'Society', 'Overall', 'Quality', 'Behaviour', 'Punctuality', 'Text']].concat(db().reviews.map(r => [r.at, r.name, r.society, r.overall, r.quality, r.behaviour, r.punctuality, r.text]))));
  };

  Pages.settings = (el) => {
    el.innerHTML = `<div class="grid" style="max-width:720px"><div class="card panel"><h3>Accounts</h3><div class="detail-list"><div><span>Admin</span><b>Varun</b></div><div><span>Customers</span><b>Self-register on the login page</b></div><div><span>Employees</span><b>Added by admin in Employees</b></div></div><div class="note"><i data-lucide="alert-triangle"></i><div>Prototype authentication only – accounts are stored in the browser and provide no real security.</div></div></div>
      <div class="card panel"><h3>Data utilities</h3><p class="muted text-sm">All data lives in this browser's LocalStorage.</p><div class="row"><button class="btn btn-outline" id="ex">${ic('download')} Export JSON backup</button><label class="btn btn-outline" style="cursor:pointer">${ic('upload')} Import JSON<input type="file" id="im" accept="application/json" hidden></label><button class="btn btn-outline" id="cn">${ic('bell-off')} Clear notifications</button><button class="btn btn-danger" id="rs">${ic('rotate-ccw')} Reset demo data</button></div></div>
      <div class="card panel"><h3>Service slots</h3><div class="row">${Store.SLOTS.map(s => `<span class="pill">${s.period}: ${s.label}</span>`).join('')}</div></div></div>`;
    $('#ex').onclick = () => download('sparkbath-backup.json', JSON.stringify(db(), null, 1), 'application/json');
    $('#im').onchange = (e) => { const f = e.target.files[0]; if (!f) return; f.text().then(t => { try { const d = JSON.parse(t); if (!d.bookings || !d.pricing) throw 0; Object.keys(db()).forEach(k => delete db()[k]); Object.assign(db(), d); Store.save(); UI.toast('Backup imported.'); setTimeout(() => location.reload(), 600); } catch (x) { UI.toast('Invalid backup file.', 'error'); } }); };
    $('#cn').onclick = () => { db().notifications = []; Store.save(); UI.toast('Notifications cleared.'); };
    $('#rs').onclick = async () => { if (await UI.confirm('This erases all bookings, reviews and settings and restores the sample data. Continue?', { title: 'Reset demo data', ok: 'Reset everything', cls: 'btn-danger' })) { Store.reset(); location.href = '../login.html'; } };
    icons();
  };

  // ---- boot -----------------------------------------------------------------
  shell();
  const content = $('#content');
  const render = () => { Pages[page](content); icons(); };
  setTimeout(render, 280);
  window.addEventListener('sb:update', () => { if (!document.querySelector('.modal-back')) { shell(); Pages[page]($('#content')); icons(); } });
})();
