/* customer.js - customer dashboard: bookings, tracking, cancel, confirm completion, reviews */
(function () {
  if (!Auth.require('customer')) return;
  const { $, $$, esc, ic, icons } = UI;
  UI.mountPublic('dash');
  const P = Pricing;
  let tab = 'upcoming';
  const ACTIVE = ['pending', 'approved', 'assigned', 'ontheway', 'inprogress'];
  const me = () => Store.currentUser();

  $('#logoutBtn').onclick = () => Auth.logout();
  UI.bell($('#bellHost'));

  const mine = () => Store.db.bookings.filter(b => b.customerId === me().id).sort((a, b) => (a.date + a.slot) < (b.date + b.slot) ? 1 : -1);

  function render() {
    const u = me(); if (!u) return;
    const all = mine();
    $('#hello').textContent = `Hi ${u.name.split(' ')[0]} 👋`;
    $('#subline').textContent = `${u.phone}${u.email ? ' · ' + u.email : ''}`;
    const up = all.filter(b => ACTIVE.includes(b.status)).sort((a, b) => (a.date + a.slot) > (b.date + b.slot) ? 1 : -1);
    const hist = all.filter(b => !ACTIVE.includes(b.status));
    const spent = all.filter(b => b.status === 'completed').reduce((a, b) => a + b.total, 0);
    const todo = hist.filter(b => b.status === 'completed' && !b.reviewId);

    $('#cStats').innerHTML = [
      ['calendar-clock', 'Upcoming', up.length, 'var(--blue-bg);color:#1d4fb8'], ['badge-check', 'Completed', hist.filter(b => b.status === 'completed').length, 'var(--green-bg);color:#11743a'],
      ['star', 'Reviews given', all.filter(b => b.reviewId).length, 'var(--amber-bg);color:#a56a00'], ['indian-rupee', 'Total spent', P.inr(spent), 'var(--mint);color:var(--teal-700)']
    ].map(s => `<div class="card stat"><div class="si" style="background:${s[3]}">${ic(s[0])}</div><div><b>${s[2]}</b><span>${s[1]}</span></div></div>`).join('');

    $('#actionBanner').innerHTML = todo.length ? `<div class="note ok" style="margin-bottom:12px"><i data-lucide="sparkles"></i><div><b>${todo.length} completed service${todo.length > 1 ? 's' : ''}</b> waiting for your confirmation &amp; review. <a href="#" id="goHist" style="text-decoration:underline;font-weight:600">View now</a></div></div>` : '';
    const gh = $('#goHist'); if (gh) gh.onclick = (e) => { e.preventDefault(); tab = 'history'; render(); };

    $('#cTabs').innerHTML = [['upcoming', 'Upcoming', up.length], ['history', 'History', hist.length]].map(t => `<button class="tab ${tab === t[0] ? 'on' : ''}" data-t="${t[0]}">${t[1]}<span class="n" style="${t[2] ? '' : 'display:none'}">${t[2]}</span></button>`).join('');
    $$('#cTabs .tab').forEach(b => b.onclick = () => { tab = b.dataset.t; render(); });

    const list = tab === 'upcoming' ? up : hist;
    $('#cList').innerHTML = list.length ? `<div class="grid">${list.map(card).join('')}</div>` : UI.empty(tab === 'upcoming' ? 'calendar-plus' : 'history', tab === 'upcoming' ? 'No upcoming bookings' : 'No past bookings yet', tab === 'upcoming' ? 'Book your first bathroom cleaning in two minutes.' : 'Completed and cancelled bookings will show up here.', tab === 'upcoming' ? '<a class="btn btn-primary" href="booking.html">Book now</a>' : '');
    icons(); bind(); maybePopup();
  }

  function card(b) {
    const idx = Store.FLOW.indexOf(b.status), stopped = ['rejected', 'cancelled'].includes(b.status);
    const emp = b.employeeId && Store.employee(b.employeeId);
    const es = emp && Store.empStats(emp.id);
    const rv = b.reviewId && Store.db.reviews.find(r => r.id === b.reviewId);
    let html = `<article class="card bk-card" data-id="${b.id}">
      <div class="bk-top"><div><div class="bk-id">${b.id}</div><h3 style="margin:2px 0 0">${esc(UI.svcName(b.service))}${b.plan === 'monthly' ? ' <span class="pill warn">Monthly plan</span>' : ''}</h3></div>${UI.badge(b.status)}</div>
      <div><div class="progress ${stopped ? 'stop' : ''}">${Store.FLOW.map((s, i) => `<i class="${stopped ? (i === 0 ? 'on' : '') : i <= idx ? 'on' : ''}"></i>`).join('')}</div>
        <div class="text-xs muted">${stopped ? esc((Store.STATUS[b.status] || {}).label) + (b.rejectReason ? ' – ' + esc(b.rejectReason) : '') : esc(Store.STATUS[b.status].label)}</div></div>
      <div class="bk-meta">
        <div><span>${ic('calendar')} Date</span><b>${UI.fmtDate(b.date)}</b></div><div><span>${ic('clock')} Time</span><b>${UI.slotLabel(b.slot)}</b></div>
        <div><span>${ic('map-pin')} Location</span><b>${esc(b.society)}<br><small class="muted">${esc(b.block)} · Flat ${esc(b.door)}</small></b></div>
        <div><span>${ic('bath')} Bathrooms</span><b>${b.bathrooms}</b></div><div><span>${ic('indian-rupee')} Price</span><b>${P.inr(b.total)}</b></div></div>`;
    if (emp && !['cancelled', 'rejected'].includes(b.status)) {
      html += `<div class="assigned-box"><div class="avatar">${UI.initials(emp.name)}</div><div class="grow" style="flex:1"><b>${esc(emp.name)}</b><div class="text-xs muted">Your cleaner · ${UI.stars(es.rating || 5, 13)} ${es.rating ? es.rating.toFixed(1) : 'New'} · ${es.completed} jobs</div></div><a class="btn btn-outline btn-sm" href="tel:${emp.phone}">${ic('phone')} ${emp.phone}</a></div>`;
    }
    if (b.instructions) html += `<div class="text-sm muted">${ic('message-square')} “${esc(b.instructions)}”</div>`;
    if (b.status === 'completed') {
      html += `<div class="compare"><div><h4>Before</h4><div class="photos">${(b.before || []).map(p => `<div class="ph"><img src="${p}" alt="Before cleaning"></div>`).join('') || '<span class="text-xs muted">No photos</span>'}</div></div>
        <div><h4>After</h4><div class="photos">${(b.after || []).map(p => `<div class="ph"><img src="${p}" alt="After cleaning"></div>`).join('') || '<span class="text-xs muted">No photos</span>'}</div></div></div>`;
      if (b.completionNotes) html += `<div class="note info"><i data-lucide="clipboard-list"></i><div><b>Cleaner's notes:</b> ${esc(b.completionNotes)}</div></div>`;
      if (!rv) html += reviewForm(b);
      else html += `<div class="review-box"><div class="row between"><b>Your review</b>${UI.stars(rv.overall)}</div><p class="text-sm" style="margin:6px 0 8px">${esc(rv.text || '—')}</p><div class="row text-xs muted"><span>Quality ${rv.quality}/5</span><span>Behaviour ${rv.behaviour}/5</span><span>Punctuality ${rv.punctuality}/5</span></div></div>`;
    }
    html += `<details class="text-sm"><summary style="cursor:pointer;color:var(--teal-700);font-weight:600">Status timeline</summary><div class="timeline" style="margin-top:12px">${b.history.map(h => `<div class="tl"><i>${ic('check')}</i><div><b>${esc((Store.STATUS[h.status] || {}).label || h.status)}</b><small>${UI.fmtDT(h.at)} · ${esc(h.by)}${h.note ? ' · ' + esc(h.note) : ''}</small></div></div>`).join('')}</div></details>`;
    if (b.status === 'pending') html += `<div class="row between"><span class="text-xs muted">You can cancel until the admin approves.</span><button class="btn btn-danger btn-sm" data-cancel="${b.id}">${ic('x-circle')} Cancel booking</button></div>`;
    else if (ACTIVE.includes(b.status)) html += `<div class="text-xs muted">${ic('info')} Need a change? Contact support – cancellation is only available before approval.</div>`;
    return html + '</article>';
  }

  function reviewForm(b) {
    return `<form class="review-box" data-review="${b.id}" novalidate><b>Rate your experience</b>
      <div class="rate-grid" style="margin-top:12px">${[['overall', 'Overall experience'], ['quality', 'Cleaning quality'], ['behaviour', 'Employee behaviour'], ['punctuality', 'Punctuality']].map(r => `<div class="rate-row"><span>${r[1]}</span><span data-star="${r[0]}"></span></div>`).join('')}</div>
      <div class="field"><label>Written feedback</label><textarea class="textarea" name="text" placeholder="Tell us what went well or what we can improve…"></textarea></div>
      <button class="btn btn-primary btn-sm" type="submit">${ic('send')} Submit review</button></form>`;
  }

  function bind() {
    $$('[data-cancel]').forEach(btn => btn.onclick = async () => {
      const b = Store.booking(btn.dataset.cancel);
      if (b.status !== 'pending') return UI.toast('This booking has already been approved and can no longer be cancelled here.', 'error');
      if (!await UI.confirm(`Cancel booking <b>${b.id}</b>? This can't be undone.`, { title: 'Cancel booking', ok: 'Yes, cancel', cls: 'btn-danger' })) return;
      Store.setStatus(b, 'cancelled', 'Customer', 'Customer cancelled');
      Store.notify('admin', null, 'Booking cancelled', `${b.id} was cancelled by ${b.customer.name}.`, b.id, 'x-circle');
      Store.save(); UI.toast('Booking cancelled.'); render();
    });
    $$('[data-confirm]').forEach(btn => btn.onclick = () => {
      const b = Store.booking(btn.dataset.confirm); b.customerConfirmedAt = new Date().toISOString();
      Store.log(b, 'completed', 'Customer', 'Customer confirmed completion'); Store.save();
      UI.toast('Thanks for confirming! Please rate your experience.'); render();
    });
    $$('form[data-review]').forEach(wireReview);
  }

  function wireReview(f) {
    {
      const vals = {};
      $$('[data-star]', f).forEach(h => { vals[h.dataset.star] = 0; UI.starInput(h, 0, v => vals[h.dataset.star] = v); });
      f.onsubmit = (e) => {
        e.preventDefault();
        const b = Store.booking(f.dataset.review);
        if (b.status !== 'completed') return UI.toast('You can review only after the service is completed.', 'error');
        if (b.reviewId) return UI.toast('You have already reviewed this booking.', 'warn');
        if (!vals.overall) return UI.toast('Please give an overall star rating.', 'error');
        const r = { id: Store.uid('rev'), bookingId: b.id, customerId: b.customerId, employeeId: b.employeeId, name: b.customer.name, society: b.society,
          overall: vals.overall, quality: vals.quality || vals.overall, behaviour: vals.behaviour || vals.overall, punctuality: vals.punctuality || vals.overall, text: f.text.value.trim(), at: Store.iso(new Date()) };
        Store.db.reviews.unshift(r); b.reviewId = r.id;
        Store.notify('admin', null, 'Customer review submitted', `${b.customer.name} rated ${b.id}: ${r.overall}★`, b.id, 'star');
        if (b.employeeId) Store.notify('employee', b.employeeId, 'New review received', `${b.customer.name} gave you ${r.overall}★ for ${b.id}.`, b.id, 'star');
        b.customerConfirmedAt = b.customerConfirmedAt || new Date().toISOString(); Store.log(b, 'completed', 'Customer', 'Customer confirmed completion');
        Store.save(); $$('.modal-back').forEach(m => m.remove()); UI.toast('Thank you! Your review has been submitted.'); render();
      };
    }
  }

  function maybePopup() {
    if (document.querySelector('.modal-back')) return;
    const b = mine().find(x => x.status === 'completed' && !x.reviewId && !sessionStorage.getItem('rate_shown_' + x.id));
    if (!b) return;
    try { sessionStorage.setItem('rate_shown_' + b.id, '1'); } catch (e) { /* ignore */ }
    const emp = b.employeeId && Store.employee(b.employeeId);
    UI.modal({ title: 'Service completed 🎉', wide: true, html: `<p class="muted" style="margin-top:0">${esc(UI.svcName(b.service))} (${b.id}) is done${emp ? ' by <b>' + esc(emp.name) + '</b>' : ''}. Please check the photos and rate your experience.</p>
      <div class="compare" style="margin-bottom:14px"><div><h4>Before</h4><div class="photos">${(b.before || []).map(p => `<div class="ph"><img src="${p}" alt="Before"></div>`).join('')}</div></div><div><h4>After</h4><div class="photos">${(b.after || []).map(p => `<div class="ph"><img src="${p}" alt="After"></div>`).join('')}</div></div></div>
      ${b.completionNotes ? `<div class="note info" style="margin-bottom:14px"><i data-lucide="clipboard-list"></i><div><b>Cleaner's notes:</b> ${esc(b.completionNotes)}</div></div>` : ''}${reviewForm(b)}`,
      footer: [{ label: 'Maybe later' }], onMount: (el) => wireReview(el.querySelector('form[data-review]')) });
  }

  $('#cList').innerHTML = UI.skeleton(2, 220);
  setTimeout(render, 350);
  window.addEventListener('sb:update', render);
})();
