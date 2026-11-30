/* employee.js - mobile-first employee app: job list + job details workflow */
(function () {
  if (!Auth.require('employee')) return;
  const { $, $$, esc, ic, icons } = UI;
  const page = document.body.dataset.page;
  const me = () => Store.currentUser();
  const today = () => Store.iso(new Date());
  const ACTIVE = ['assigned', 'ontheway', 'inprogress'];
  const mine = () => Store.db.bookings.filter(b => b.employeeId === me().id);
  let tab = 'today';

  function header(sub) {
    const u = me(), s = Store.empStats(u.id);
    return `<header class="emp-head"><div class="row between" style="flex-wrap:nowrap"><div class="row" style="flex-wrap:nowrap"><div class="avatar">${UI.initials(u.name)}</div><div><h2>${esc(u.name)}</h2><div class="text-xs" style="color:#b9c8da">${esc(u.area)} · ${u.phone}</div></div></div>
      <div class="row" style="flex-wrap:nowrap;gap:8px"><span id="bellHost"></span><button class="icon-btn" id="lo" aria-label="Log out">${ic('log-out')}</button></div></div>
      <div class="row between" style="margin-top:16px;color:#dbe6f3;font-size:.85rem"><span>${sub}</span><label class="row" style="gap:8px;cursor:pointer"><span>${u.duty === 'on' ? 'On duty' : 'Off duty'}</span><input type="checkbox" id="duty" ${u.duty === 'on' ? 'checked' : ''} style="width:36px;height:20px;accent-color:#0fb5a3"></label></div></header>`;
  }
  function bindHeader() {
    $('#lo').onclick = () => Auth.logout();
    $('#duty').onchange = (e) => { Store.employee(me().id).duty = e.target.checked ? 'on' : 'off'; Store.save(); UI.toast(e.target.checked ? 'You are on duty.' : 'You are off duty – admin cannot assign new jobs.', e.target.checked ? 'success' : 'warn'); boot(); };
    UI.bell($('#bellHost'));
  }

  // ==========================================================================
  // LIST PAGE
  // ==========================================================================
  function jobCard(b, isToday) {
    return `<article class="card job-card ${isToday ? 'today' : ''}"><div class="row between"><div><span class="bk-id">${b.id}</span><h3 style="margin:0">${esc(UI.svcName(b.service))}</h3></div>${UI.badge(b.status)}</div>
      <div class="job-line">${ic('clock')}<div><b>${UI.fmtDate(b.date)}</b> · ${UI.slotLabel(b.slot)}${b.status === 'assigned' && !b.acceptedAt ? ' <span class="pill warn">Needs accept</span>' : ''}${b.date < today() && ACTIVE.includes(b.status) ? ' <span class="pill no">Overdue</span>' : ''}</div></div>
      <div class="job-line">${ic('user')}<div><b>${esc(b.customer.name)}</b> · <a href="tel:${esc(b.customer.phone)}" style="color:var(--teal-700);font-weight:600">${esc(b.customer.phone)}</a></div></div>
      <div class="job-line">${ic('map-pin')}<div><b>${esc(b.society)}</b><br>${esc(b.block)} · Floor ${esc(b.floor)} · Door ${esc(b.door)}</div></div>
      <div class="job-line">${ic('bath')}<div>${b.bathrooms} bathroom${b.bathrooms > 1 ? 's' : ''} · ${esc(b.condition)} condition</div></div>
      ${b.instructions ? `<div class="job-line">${ic('message-square')}<div class="muted">“${esc(b.instructions)}”</div></div>` : ''}
      <a class="btn ${b.status === 'completed' ? 'btn-outline' : 'btn-primary'} btn-block" href="job-details.html?id=${b.id}">${b.status === 'completed' ? 'View job' : b.status === 'assigned' && !b.acceptedAt ? 'Review &amp; accept' : 'Open job'} ${ic('arrow-right')}</a></article>`;
  }
  function renderList() {
    const u = me(), all = mine(), s = Store.empStats(u.id), t = today();
    const todayJobs = all.filter(b => ACTIVE.includes(b.status) && b.date <= t).sort((a, b) => (a.date + a.slot) > (b.date + b.slot) ? 1 : -1);
    const upcoming = all.filter(b => b.status === 'assigned' && b.date > t).sort((a, b) => (a.date + a.slot) > (b.date + b.slot) ? 1 : -1);
    const done = all.filter(b => b.status === 'completed').sort((a, b) => (a.date + a.slot) < (b.date + b.slot) ? 1 : -1);
    const lists = { today: todayJobs, upcoming, done };
    $('#app').innerHTML = header(`${new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'short' })}`) +
      `<div class="emp-stats"><div class="card stat"><b>${todayJobs.length}</b><span>Today</span></div><div class="card stat"><b>${s.completed}</b><span>Jobs done</span></div><div class="card stat"><b>${s.rating ? s.rating.toFixed(1) : '–'} ★</b><span>${s.reviews} reviews</span></div></div>
      <div class="emp-body"><h3 style="margin:4px 0 0">${{ today: "Today's jobs", upcoming: 'Upcoming jobs', done: 'Completed jobs' }[tab]}</h3>
        ${lists[tab].length ? lists[tab].map(b => jobCard(b, tab === 'today')).join('') : `<div class="card">${UI.empty(tab === 'done' ? 'badge-check' : 'coffee', tab === 'today' ? 'No jobs for today' : tab === 'upcoming' ? 'Nothing upcoming' : 'No completed jobs yet', tab === 'today' ? 'Enjoy the break – new assignments appear here instantly.' : 'Jobs assigned by admin will show up here.')}</div>`}</div>
      <nav class="bottom-nav" aria-label="Jobs">${[['today', 'Today', 'sun', todayJobs.length], ['upcoming', 'Upcoming', 'calendar', upcoming.length], ['done', 'Completed', 'badge-check', done.length]].map(x => `<button data-t="${x[0]}" class="${tab === x[0] ? 'on' : ''}">${ic(x[2])}${x[1]}${x[3] ? ` (${x[3]})` : ''}</button>`).join('')}</nav>`;
    icons(); bindHeader();
    $$('.bottom-nav button').forEach(b => b.onclick = () => { tab = b.dataset.t; renderList(); window.scrollTo(0, 0); });
  }

  // ==========================================================================
  // JOB DETAILS PAGE
  // ==========================================================================
  function renderJob() {
    const id = new URLSearchParams(location.search).get('id'); const b = Store.booking(id);
    if (!b || b.employeeId !== me().id) { $('#app').innerHTML = header('Job') + `<div class="emp-body" style="margin-top:-40px"><div class="card">${UI.empty('lock', 'Job not available', 'This job is not assigned to you.', '<a class="btn btn-primary" href="dashboard.html">Back to jobs</a>')}</div></div>`; icons(); bindHeader(); return; }

    const accepted = !!b.acceptedAt, st = b.status;
    const steps = [
      ['View assigned job', true], ['Accept job', accepted], ['On the way', ['ontheway', 'inprogress', 'completed'].includes(st)], ['Arrived at apartment', !!b.arrivedAt],
      ['Service started', ['inprogress', 'completed'].includes(st)], ['Before photos', b.before.length > 0], ['Cleaning finished', !!b.cleaningDoneAt || st === 'completed'], ['After photos', b.after.length > 0], ['Completion notes', !!(b.completionNotes || '').trim()], ['Mark completed', st === 'completed']];
    const firstPending = steps.findIndex(s => !s[1]);

    let action = '';
    if (st === 'assigned' && !accepted) action = `<button class="btn btn-primary btn-block btn-lg" data-do="accept">${ic('check')} Accept job</button><button class="btn btn-outline btn-block" data-do="decline">Can't make it – decline</button>`;
    else if (st === 'assigned') action = `<button class="btn btn-primary btn-block btn-lg" data-do="ontheway">${ic('navigation')} I'm on the way</button>`;
    else if (st === 'ontheway' && !b.arrivedAt) action = `<button class="btn btn-primary btn-block btn-lg" data-do="arrived">${ic('map-pin-check')} I've arrived</button>`;
    else if (st === 'ontheway') action = `<button class="btn btn-primary btn-block btn-lg" data-do="start">${ic('play')} Start service</button>`;
    else if (st === 'inprogress' && !b.before.length) action = `<div class="note info"><i data-lucide="camera"></i><div>Upload at least one <b>before-cleaning</b> photo to continue.</div></div>`;
    else if (st === 'inprogress' && !b.cleaningDoneAt) action = `<button class="btn btn-primary btn-block btn-lg" data-do="finish">${ic('sparkles')} Cleaning finished</button>`;
    else if (st === 'inprogress') action = `<button class="btn btn-success btn-block btn-lg" data-do="complete" ${b.after.length ? '' : 'disabled'}>${ic('badge-check')} Mark service completed</button>${b.after.length ? '' : '<div class="text-xs muted" style="text-align:center">Upload an after-cleaning photo to enable completion.</div>'}`;

    const photoBlock = (key, title, enabled) => `<div class="card card-pad"><div class="row between"><h3 style="margin:0">${title}</h3><span class="pill">${b[key].length} photo${b[key].length === 1 ? '' : 's'}</span></div>
      <div class="photos" style="margin:12px 0">${b[key].map((p, i) => `<div class="ph"><img src="${p}" alt="${title}">${st !== 'completed' ? `<button class="rm" data-rm="${key}:${i}" aria-label="Remove photo">${ic('x')}</button>` : ''}</div>`).join('') || '<span class="text-xs muted">No photos yet</span>'}</div>
      ${enabled ? `<label class="dropzone">${ic('camera')}<br><b>Tap to take / upload photos</b><br><span class="text-xs">JPG or PNG · auto-compressed</span><input type="file" accept="image/*" capture="environment" multiple data-up="${key}"></label>` : ''}</div>`;

    $('#app').innerHTML = header(`<a href="dashboard.html" style="color:#5eead4;display:flex;gap:6px;align-items:center">${ic('arrow-left')} All jobs</a>`) +
      `<div class="emp-body" style="margin-top:-44px">
        <article class="card job-card"><div class="row between"><div><span class="bk-id">${b.id}</span><h3 style="margin:0">${esc(UI.svcName(b.service))}</h3></div>${UI.badge(b.status)}</div>
          <div class="job-line">${ic('clock')}<div><b>${UI.fmtDate(b.date)}</b> · ${UI.slotLabel(b.slot)}</div></div>
          <div class="job-line">${ic('user')}<div><b>${esc(b.customer.name)}</b></div></div>
          <a class="btn btn-outline btn-block" href="tel:${esc(b.customer.phone)}">${ic('phone')} Call ${esc(b.customer.phone)}</a>
          <div class="job-line">${ic('map-pin')}<div><b>${esc(b.society)}</b><br>${esc(b.address)}<br>${esc(b.block)} · Floor ${esc(b.floor)} · Door ${esc(b.door)}</div></div>
          <div class="job-line">${ic('bath')}<div>${b.bathrooms} bathroom${b.bathrooms > 1 ? 's' : ''} · ${esc(b.condition)} · est. ${Math.floor(Store.durationMins(b) / 60)}h ${Store.durationMins(b) % 60}m</div></div>
          ${b.instructions ? `<div class="note info"><i data-lucide="message-square"></i><div><b>Customer note:</b> ${esc(b.instructions)}</div></div>` : ''}</article>
        <div class="card card-pad"><h3>Job progress</h3><div class="wf">${steps.map((s, i) => `<div class="wf-step ${s[1] ? 'done' : i === firstPending ? 'now' : ''}"><i>${s[1] ? ic('check') : ''}</i>${i + 1}. ${s[0]}</div>`).join('')}</div></div>
        ${['inprogress', 'completed'].includes(st) ? photoBlock('before', 'Before-cleaning photos', st === 'inprogress') : ''}
        ${st === 'inprogress' && b.cleaningDoneAt || st === 'completed' ? photoBlock('after', 'After-cleaning photos', st === 'inprogress') : ''}
        ${(st === 'inprogress' && b.cleaningDoneAt) || st === 'completed' ? `<div class="card card-pad"><h3>Completion notes</h3><textarea class="textarea" id="notes" ${st === 'completed' ? 'disabled' : ''} placeholder="Anything the customer or admin should know…">${esc(b.completionNotes || '')}</textarea></div>` : ''}
        ${st === 'completed' ? `<div class="note ok"><i data-lucide="badge-check"></i><div>Job completed ${UI.fmtDT(b.completedAt)}. ${b.reviewId ? 'Customer has reviewed this job.' : 'Waiting for the customer to confirm and review.'}</div></div>` : ''}
        ${['cancelled', 'rejected'].includes(st) ? `<div class="note"><i data-lucide="ban"></i><div>This job was ${st}.</div></div>` : ''}
        ${action ? `<div class="action-bar">${action}</div>` : ''}</div>`;
    icons(); bindHeader();
    bindJob(b);
  }

  function bindJob(b) {
    const cust = (title, text, icon) => Store.notify('customer', b.customerId, title, text, b.id, icon);
    const admin = (title, text, icon) => Store.notify('admin', null, title, text, b.id, icon);
    const done = (msg) => { Store.save(); UI.toast(msg); renderJob(); };
    $$('[data-do]').forEach(btn => btn.onclick = async () => {
      const a = btn.dataset.do, me_ = me();
      if (a === 'accept') { b.acceptedAt = new Date().toISOString(); Store.log(b, 'assigned', 'Employee', 'Job accepted'); admin('Job accepted', `${me_.name} accepted ${b.id}.`, 'check-circle-2'); cust('Cleaner confirmed', `${me_.name} accepted your booking ${b.id}.`, 'user-check'); done('Job accepted.'); }
      else if (a === 'decline') { if (!await UI.confirm('Decline this job? Admin will reassign it.', { ok: 'Decline job', cls: 'btn-danger' })) return;
        b.employeeId = null; b.acceptedAt = null; Store.setStatus(b, 'approved', 'Employee', `${me_.name} declined`); admin('Job declined', `${me_.name} declined ${b.id}. Please reassign.`, 'alert-triangle'); Store.save(); UI.toast('Job declined.', 'warn'); setTimeout(() => location.href = 'dashboard.html', 500); }
      else if (a === 'ontheway') { Store.setStatus(b, 'ontheway', 'Employee'); cust('Employee on the way', `${me_.name} is on the way to your apartment.`, 'navigation'); done('Status: On the way'); }
      else if (a === 'arrived') { b.arrivedAt = new Date().toISOString(); Store.log(b, 'ontheway', 'Employee', 'Arrived at apartment'); cust('Employee arrived', `${me_.name} has arrived at your apartment.`, 'map-pin'); done('Marked as arrived.'); }
      else if (a === 'start') { b.startedAt = new Date().toISOString(); Store.setStatus(b, 'inprogress', 'Employee', 'Service started'); cust('Service started', `Cleaning of ${b.id} has started.`, 'play'); admin('Service started', `${b.id} is in progress.`, 'play'); done('Service started. Upload before photos.'); }
      else if (a === 'finish') { if (!b.before.length) return UI.toast('Upload before photos first.', 'error'); b.cleaningDoneAt = new Date().toISOString(); Store.log(b, 'inprogress', 'Employee', 'Cleaning finished'); done('Great! Now upload after-cleaning photos.'); }
      else if (a === 'complete') {
        if (!b.before.length || !b.after.length) return UI.toast('Before and after photos are required.', 'error');
        const n = $('#notes'); b.completionNotes = n ? n.value.trim() : b.completionNotes; b.completedAt = new Date().toISOString();
        Store.setStatus(b, 'completed', 'Employee', b.completionNotes || '');
        cust('Service completed', `${b.id} is complete. Review the photos, confirm and rate ${me_.name}.`, 'badge-check'); admin('Service completed', `${me_.name} completed ${b.id}.`, 'badge-check'); done('Service completed. Well done! 🎉');
      }
    });
    const notes = $('#notes'); if (notes && !notes.disabled) notes.onchange = () => { b.completionNotes = notes.value.trim(); Store.save(); renderJob(); };
    $$('[data-up]').forEach(inp => inp.onchange = async () => {
      const key = inp.dataset.up; const files = Array.from(inp.files); if (!files.length) return;
      const lbl = inp.closest('.dropzone'); lbl.style.opacity = .6;
      try { for (const f of files) b[key].push(await UI.readImage(f)); if (Store.save()) UI.toast(`${files.length} photo${files.length > 1 ? 's' : ''} added.`); }
      catch (e) { UI.toast(e.message || 'Upload failed', 'error'); }
      renderJob();
    });
    $$('[data-rm]').forEach(btn => btn.onclick = () => { const [k, i] = btn.dataset.rm.split(':'); b[k].splice(+i, 1); Store.save(); renderJob(); });
  }

  function boot() { page === 'list' ? renderList() : renderJob(); }
  $('#app').innerHTML = `<div style="padding:20px">${UI.skeleton(3, 120)}</div>`;
  setTimeout(boot, 250);
  window.addEventListener('sb:update', () => { if (!document.querySelector('.modal-back') && !document.activeElement.matches('textarea')) boot(); });
})();
