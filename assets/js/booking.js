/* booking.js - 5-step booking wizard (service > details > date/time > summary > confirmation) */
(function () {
  const { $, $$, esc, ic, icons } = UI;
  UI.mountPublic('booking');
  const P = Pricing;
  const params = new URLSearchParams(location.search);
  const STEPS = ['Service', 'Details', 'Date & time', 'Summary', 'Confirmed'];
  const st = {
    step: 1,
    service: Store.service(params.get('service')) ? params.get('service') : 'standard',
    plan: params.get('plan') === 'monthly' ? 'monthly' : 'one-time',
    bathrooms: Math.min(8, Math.max(1, +params.get('bathrooms') || 1)),
    date: '', slot: '', promo: '', promoMsg: ''
  };
  const form = $('#detailsForm');
  const today = () => Store.iso(new Date());
  const societyByName = (n) => Store.db.societies.find(s => s.name.toLowerCase() === (n || '').trim().toLowerCase());
  const currentPrice = () => {
    const soc = societyByName(form.society.value);
    return P.calc({ service: st.service, bathrooms: st.bathrooms, condition: form.condition.value, societyId: soc && soc.id, promo: st.promo, plan: st.plan, date: st.date });
  };

  // ---- step 1 ---------------------------------------------------------------
  function renderServices() {
    $('#svcOpts').innerHTML = Store.SERVICES.map(s => `
      <label class="opt"><input type="radio" name="service" value="${s.id}" ${s.id === st.service ? 'checked' : ''}>
        <div class="box"><div class="oi ${s.grad}">${ic(s.icon)}</div><div><b>${esc(s.name)}</b><small>${esc(s.short)}</small><div class="p">From ${P.inr(P.startingPrice(s.id))} / bathroom</div></div></div></label>`).join('');
    $$('input[name=service]').forEach(r => r.onchange = () => { st.service = r.value; if (st.service !== 'standard' && st.plan === 'monthly') { st.plan = 'one-time'; $('#monthlyChk').checked = false; } renderSummary(); });
    $('#monthlyChk').checked = st.plan === 'monthly';
    $('#monthlyTxt').textContent = `${Store.db.pricing.monthly.visits} visits a month with the same assigned cleaner · ${P.inr(Store.db.pricing.monthly.perBathroom)} per bathroom (standard cleaning).`;
    icons();
  }
  $('#monthlyChk').onchange = (e) => {
    st.plan = e.target.checked ? 'monthly' : 'one-time';
    if (e.target.checked) { st.service = 'standard'; $$('input[name=service]').forEach(r => r.checked = r.value === 'standard'); }
    renderSummary();
  };

  // ---- step 2 ---------------------------------------------------------------
  function renderBathSeg() {
    $('#bathSeg').innerHTML = [1, 2, 3, 4, 5, 6].map(n => `<label><input type="radio" name="bathrooms" value="${n}" ${n === st.bathrooms ? 'checked' : ''}><span>${n}${n === 6 ? '+' : ''}</span></label>`).join('');
    $$('input[name=bathrooms]').forEach(r => r.onchange = () => { st.bathrooms = +r.value; renderSummary(); });
  }
  function initDetails() {
    $('#socList').innerHTML = Store.db.societies.map(s => `<option value="${esc(s.name)}">`).join('');
    const u = Store.currentUser();
    if (u && u.role === 'customer') { form.elements.name.value = u.name; form.phone.value = u.phone; form.email.value = u.email || ''; }
    form.society.addEventListener('input', societyChanged); form.society.addEventListener('change', societyChanged);
    form.condition && $$('input[name=condition]').forEach(r => r.onchange = renderSummary);
  }
  function societyChanged() {
    const s = societyByName(form.society.value);
    $('#blockList').innerHTML = s ? s.blocks.map(b => `<option value="${esc(b)}">`).join('') : '';
    if (s && !form.address.value) form.address.value = `${s.address}, ${s.location}`;
    $('#socNote').innerHTML = s ? (s.status === 'Active'
      ? `<div class="note ok"><i data-lucide="party-popper"></i><div><b>${esc(s.name)}</b> has a SparkBath contract – you get <b>${s.discountPct}% resident discount</b> automatically.</div></div>`
      : `<div class="note info"><i data-lucide="info"></i><div>${esc(s.name)} contract starts soon – discounts apply once it is active.</div></div>`) : '';
    icons(); renderSummary();
  }

  // ---- step 3 ---------------------------------------------------------------
  function renderDates() {
    const strip = $('#dateStrip'); const days = [];
    for (let i = 0; i < 7; i++) days.push(Store.addDays(i));
    strip.innerHTML = days.map(d => { const x = new Date(d + 'T12:00:00'); return `<button type="button" class="day ${d === st.date ? 'on' : ''}" data-d="${d}"><small>${i18(x, 'weekday')}</small><b>${x.getDate()}</b><small>${i18(x, 'month')}</small></button>`; }).join('');
    $$('.day', strip).forEach(b => b.onclick = () => pickDate(b.dataset.d));
    const dp = $('#datePick'); dp.min = today(); dp.value = st.date;
    dp.onchange = () => pickDate(dp.value);
  }
  const i18 = (d, k) => d.toLocaleDateString('en-IN', k === 'weekday' ? { weekday: 'short' } : { month: 'short' });
  function pickDate(d) {
    const err = $('#dateErr');
    if (!d || d < today()) { err.style.display = 'block'; err.textContent = 'Please choose today or a future date.'; err.style.color = 'var(--red)'; $('#datePick').value = ''; return; }
    err.style.display = 'none'; st.date = d; st.slot = ''; renderDates(); renderSlots(); renderSummary();
  }
  function renderSlots() {
    const wrap = $('#slotsWrap');
    if (!st.date) { wrap.innerHTML = `<div class="note info"><i data-lucide="calendar"></i><div>Select a date to see available time slots.</div></div>`; icons(); return; }
    const nowH = new Date().getHours() + (new Date().getMinutes() > 0 ? 1 : 0);
    const isToday = st.date === today();
    wrap.innerHTML = ['Morning', 'Afternoon', 'Evening'].map(per => `<div class="slot-group"><h4>${ic(per === 'Morning' ? 'sunrise' : per === 'Afternoon' ? 'sun' : 'sunset')} ${per}</h4><div class="slots">${Store.SLOTS.filter(s => s.period === per).map(s => {
      const past = isToday && s.start <= nowH + 1; // need ≥1h notice
      return `<button type="button" class="slot ${st.slot === s.id ? 'on' : ''}" data-s="${s.id}" ${past ? 'disabled title="This slot has passed"' : ''}>${s.label}</button>`; }).join('')}</div></div>`).join('') +
      (P.isWeekend(st.date) ? `<div class="note"><i data-lucide="calendar-clock"></i><div>Weekend slots carry a small extra charge (${P.inr(Store.db.pricing.weekendCharge)}).</div></div>` : '');
    $$('.slot', wrap).forEach(b => b.onclick = () => { st.slot = b.dataset.s; renderSlots(); renderSummary(); });
    icons();
  }

  // ---- step 4 / summary -----------------------------------------------------
  function renderReview() {
    const f = form, soc = societyByName(f.society.value), s = Store.service(st.service), p = currentPrice();
    const rows = [['Service', s.name + (st.plan === 'monthly' ? ' (Monthly plan)' : '')], ['Bathrooms', st.bathrooms], ['Condition', f.condition.value[0].toUpperCase() + f.condition.value.slice(1)], ['Customer', `${f.elements.name.value} · +91 ${f.phone.value}`], ['Society', f.society.value + (soc && soc.status === 'Active' ? ' ✓ partner' : '')], ['Address', `${f.block.value}, Floor ${f.floor.value}, Flat ${f.door.value}`], ['Date', UI.fmtDate(st.date)], ['Time slot', UI.slotLabel(st.slot)], ['Estimated total', P.inr(p.total)]];
    $('#reviewList').innerHTML = rows.map(r => `<div><span>${r[0]}</span><b>${esc(r[1])}</b></div>`).join('');
  }
  function renderSummary() {
    const p = currentPrice(), s = Store.service(st.service);
    $('#summary').innerHTML = `<h3 style="margin-bottom:4px">Price summary</h3><span class="demo-pill">Demo pricing</span>
      <div style="margin:14px 0 6px"><b>${esc(s.name)}</b><div class="muted text-sm">${st.bathrooms} bathroom${st.bathrooms > 1 ? 's' : ''}${st.date ? ' · ' + UI.fmtShort(st.date) : ''}${st.slot ? ' · ' + UI.slotLabel(st.slot) : ''}</div></div>
      ${p.lines.map(l => `<div class="sum-line ${l.type === 'disc' ? 'disc' : ''}"><span>${esc(l.label)}</span><b>${l.amount < 0 ? '−' : ''}${P.inr(Math.abs(l.amount))}</b></div>`).join('')}
      <div class="promo-row"><input class="input" id="promoIn" placeholder="Promo code" value="${esc(st.promo)}"><button class="btn btn-outline btn-sm" id="promoBtn" type="button">Apply</button></div>
      <div class="text-xs" style="min-height:18px;color:${p.promoApplied ? 'var(--green)' : 'var(--red)'}">${esc(st.promoMsg)}</div>
      <div class="sum-total"><span>Total</span><span>${P.inr(p.total)}</span></div>
      <p class="text-xs muted" style="margin:10px 0 0">Try <b>SPARK10</b> or <b>FRESH50</b>. Pay after service.</p>`;
    $('#promoBtn').onclick = () => { const c = $('#promoIn').value.trim().toUpperCase(); if (!c) { st.promo = ''; st.promoMsg = ''; } else if (P.findPromo(c)) { st.promo = c; st.promoMsg = c + ' applied!'; } else { st.promo = ''; st.promoMsg = 'Invalid or expired code'; } renderSummary(); };
    $('#promoIn').onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); $('#promoBtn').click(); } };
    if (st.step === 4) renderReview();
  }

  // ---- navigation -----------------------------------------------------------
  function show(n) {
    st.step = n;
    $$('.wiz-panel').forEach(p => p.classList.toggle('on', +p.dataset.step === n));
    $('#stepper').innerHTML = STEPS.map((l, i) => `<div class="st ${i + 1 < n ? 'done' : i + 1 === n ? 'on' : ''}"><i></i>${i + 1}. ${l}</div>`).join('');
    $('#backBtn').style.visibility = n === 1 ? 'hidden' : 'visible';
    $('#nextBtn').innerHTML = n === 4 ? `${ic('check-circle-2')} Confirm booking` : `Continue ${ic('arrow-right')}`;
    if (n === 3) { renderDates(); renderSlots(); }
    if (n === 4) renderReview();
    icons(); window.scrollTo({ top: 60, behavior: 'smooth' });
  }
  function validStep(n) {
    if (n === 2) {
      const ok = UI.validate(form, {
        name: { required: true, pattern: /^[A-Za-z .'-]{2,}$/, msg: 'Enter your full name' },
        phone: { required: true, pattern: /^[6-9]\d{9}$/, msg: 'Enter a valid 10-digit Indian mobile number' },
        email: { pattern: /^[^@\s]+@[^@\s]+\.[^@\s]+$/, msg: 'Enter a valid email' },
        society: { required: true }, block: { required: true }, address: { required: true }, floor: { required: true }, door: { required: true }
      });
      if (!ok) UI.toast('Please complete the highlighted fields.', 'error');
      return ok;
    }
    if (n === 3) {
      if (!st.date || st.date < today()) { UI.toast('Please choose a valid date (not in the past).', 'error'); return false; }
      if (!st.slot) { UI.toast('Please choose a time slot.', 'error'); return false; }
    }
    if (n === 4 && !$('#agree').checked) { UI.toast('Please confirm the details to continue.', 'warn'); return false; }
    return true;
  }
  $('#nextBtn').onclick = () => { if (!validStep(st.step)) return; if (st.step < 4) show(st.step + 1); else submit(); };
  $('#backBtn').onclick = () => st.step > 1 && show(st.step - 1);
  form.addEventListener('submit', e => e.preventDefault());

  // ---- submit ---------------------------------------------------------------
  function submit() {
    const btn = $('#nextBtn'); UI.setBtnLoading(btn, true);
    setTimeout(() => {
      const db = Store.db, f = form, price = currentPrice(), soc = societyByName(f.society.value);
      const sess = Store.currentUser();
      let cust = sess && sess.role === 'customer' ? sess : db.customers.find(c => c.phone === f.phone.value.trim());
      if (!cust) {
        cust = { id: Store.uid('cus'), name: f.elements.name.value.trim(), phone: f.phone.value.trim(), email: f.email.value.trim(), password: 'demo123', createdAt: Store.iso(new Date()) };
        db.customers.push(cust);
      }
      const b = {
        id: Store.newBookingId(), customerId: cust.id, customer: { name: f.elements.name.value.trim(), phone: f.phone.value.trim(), email: f.email.value.trim() },
        societyId: soc ? soc.id : null, society: f.society.value.trim(), address: f.address.value.trim(), block: f.block.value.trim(), floor: f.floor.value.trim(), door: f.door.value.trim(),
        service: st.service, plan: st.plan, bathrooms: st.bathrooms, condition: f.condition.value, instructions: f.instructions.value.trim(),
        date: st.date, slot: st.slot, promo: st.promo, price, total: price.total, status: 'pending', employeeId: null, history: [], before: [], after: [], createdAt: new Date().toISOString()
      };
      Store.log(b, 'pending', 'Customer', 'Booking requested');
      db.bookings.unshift(b);
      Store.notify('admin', null, 'New booking request', `${b.id} · ${b.customer.name} · ${UI.svcName(b.service)} · ${UI.fmtShort(b.date)}`, b.id, 'calendar-plus');
      Store.notify('customer', cust.id, 'Booking requested', `${b.id} is pending admin approval. We'll notify you once it's confirmed.`, b.id, 'calendar-plus');
      Store.save();
      if (!sess) Store.login('customer', cust.id);
      UI.setBtnLoading(btn, false);
      success(b);
    }, 1000);
  }
  function success(b) {
    $('#bookingWrap').classList.add('hidden');
    const w = $('#successWrap'); w.classList.remove('hidden');
    w.innerHTML = `<div class="card success-card"><div class="check-anim"><i data-lucide="check"></i></div>
      <h2 style="margin-bottom:6px">Booking request sent!</h2><p class="muted">Thank you, ${esc(b.customer.name.split(' ')[0])}. Your request is waiting for admin approval.</p>
      <div class="bid" id="bidTxt">${b.id}</div><div>${UI.badge('pending')} <span class="text-sm muted">Pending Admin Approval</span></div>
      <div class="detail-list"><div><span>Service</span><b>${esc(UI.svcName(b.service))}${b.plan === 'monthly' ? ' (Monthly)' : ''}</b></div><div><span>Bathrooms</span><b>${b.bathrooms}</b></div><div><span>Date</span><b>${UI.fmtDate(b.date)}</b></div><div><span>Time</span><b>${UI.slotLabel(b.slot)}</b></div><div><span>Address</span><b>${esc(b.society)}, ${esc(b.block)}, ${esc(b.door)}</b></div><div><span>Total (pay after service)</span><b>${P.inr(b.total)}</b></div></div>
      <div class="note info" style="text-align:left"><i data-lucide="info"></i><div>No employee has been assigned yet. You'll see updates in your dashboard once the admin approves and assigns a cleaner.</div></div>
      <div class="row" style="justify-content:center;margin-top:22px"><a class="btn btn-primary" href="customer-dashboard.html">${ic('layout-dashboard')} Track my booking</a><a class="btn btn-outline" href="index.html">Back to home</a><a class="btn btn-ghost" href="booking.html">Book another</a></div></div>`;
    icons(); window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  // init
  renderServices(); renderBathSeg(); initDetails(); renderSummary(); show(1);
})();
