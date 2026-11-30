/* home.js - homepage dynamic sections (prices, reviews, stats, enquiry form) */
(function () {
  const { $, esc, ic, icons, stars, initials } = UI;
  UI.mountPublic('home');

  function render() {
    const db = Store.db, P = Pricing;

    // packages (standard cleaning, weekday)
    const items = [1, 2, 3, 4].map(n => ({ n, price: P.packagePrice(n), per: P.packagePrice(n) / n }));
    $('#pkgGrid').innerHTML = items.map((p, i) => `
      <div class="card pkg hover-lift reveal ${i === 1 ? 'featured' : ''}">${i === 1 ? '<span class="tag">MOST POPULAR</span>' : ''}
        <h3>${p.n} Bathroom${p.n > 1 ? 's' : ''}</h3><div class="price">${P.inr(p.price)}</div><div class="per">${P.inr(p.per)} per bathroom</div>
        <ul><li>${ic('check')} Toilet, basin &amp; floor</li><li>${ic('check')} Tiles &amp; fittings wipe</li><li>${ic('check')} Before/after photos</li>${p.n > 1 ? `<li>${ic('check')} Save ${P.inr(P.packagePrice(1) * p.n - p.price)} vs single</li>` : ''}</ul>
        <a class="btn ${i === 1 ? 'btn-primary' : 'btn-outline'} btn-block" href="booking.html?service=standard&bathrooms=${p.n}">Book now</a></div>`).join('') + `
      <div class="card pkg hover-lift reveal" style="background:var(--navy);color:#fff;border-color:var(--navy)"><span class="tag" style="background:var(--amber);color:#3a2600">SAVE MORE</span>
        <h3 style="color:#fff">Monthly Plan</h3><div class="price" style="color:#fff">${P.inr(db.pricing.monthly.perBathroom)}</div><div class="per" style="color:#9fb2c8">${db.pricing.monthly.visits} visits · per bathroom / month</div>
        <ul style="color:#dbe6f3"><li>${ic('check')} Same assigned cleaner</li><li>${ic('check')} Weekly recurring visits</li><li>${ic('check')} Priority slots</li></ul>
        <a class="btn btn-primary btn-block" href="booking.html?service=standard&plan=monthly">Start monthly plan</a></div>`;

    // stats
    const done = db.bookings.filter(b => b.status === 'completed').length;
    const pr = Store.platformRating();
    const act = db.societies.filter(s => s.status === 'Active').length;
    $('#stats').innerHTML = [
      [act + '+', 'Partner societies'], [(done + 1200).toLocaleString('en-IN') + '+', 'Bathrooms cleaned'],
      [pr.avg ? pr.avg.toFixed(1) + ' / 5' : '4.9 / 5', 'Average rating'], [db.employees.length + '+', 'Verified professionals']
    ].map(s => `<div><b>${s[0]}</b><span>${s[1]}</span></div>`).join('');
    $('#heroSocCount').textContent = act + ' apartment';
    $('#heroRating').textContent = (pr.avg || 4.9).toFixed(1) + ' ★ rating';
    $('#heroRevCount').textContent = `from ${pr.count} resident reviews`;
    $('#offerLine').textContent = db.pricing.offerBanner || 'Book in under two minutes.';
    $('#partnerLogos').innerHTML = db.societies.map(s => `<span class="logo-chip" style="background:rgba(255,255,255,.08);border-color:rgba(255,255,255,.12);color:#dbe6f3">${ic('building-2')} ${esc(s.name)}</span>`).join('');

    // reviews
    const revs = db.reviews.slice().sort((a, b) => (b.at > a.at ? 1 : -1));
    const dist = [5, 4, 3, 2, 1].map(k => revs.filter(r => r.overall === k).length);
    $('#ratingBox').innerHTML = `<div class="big">${pr.avg ? pr.avg.toFixed(1) : '–'}</div>${stars(pr.avg)}<p class="muted text-sm" style="margin:6px 0 14px">Based on ${pr.count} verified reviews</p>` +
      dist.map((c, i) => `<div class="bar-row"><span>${5 - i}★</span><div class="bar"><i style="width:${pr.count ? c / pr.count * 100 : 0}%"></i></div><span>${c}</span></div>`).join('');
    $('#reviewGrid').innerHTML = revs.length ? revs.slice(0, 6).map(r => `<article class="card review hover-lift reveal">${stars(r.overall)}<p>“${esc(r.text || 'Great service!')}”</p><div class="who"><div class="avatar">${initials(r.name)}</div><div><b>${esc(r.name)}</b><br><span class="text-xs muted">${esc(r.society || '')}</span></div></div></article>`).join('') : UI.empty('message-square', 'No reviews yet', 'Be the first to rate a completed service.');
    icons(); UI.reveal();
  }
  render();
  window.addEventListener('sb:update', render);

  // enquiry form
  const form = $('#enqForm');
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const ok = UI.validate(form, {
      society: { required: true }, location: { required: true }, blocks: { required: true, min: 1 }, flats: { required: true, min: 1 },
      contact: { required: true }, phone: { required: true, pattern: /^[6-9]\d{9}$/, msg: 'Enter a valid 10-digit mobile number' },
      email: { required: true, pattern: /^[^@\s]+@[^@\s]+\.[^@\s]+$/, msg: 'Enter a valid email' }, residents: { required: true, min: 1 }
    });
    if (!ok) return UI.toast('Please fix the highlighted fields.', 'error');
    const f = Object.fromEntries(new FormData(form));
    const btn = form.querySelector('button[type=submit]'); UI.setBtnLoading(btn, true);
    setTimeout(() => {
      Store.db.enquiries.unshift({ id: Store.uid('enq'), society: f.society.trim(), location: f.location.trim(), blocks: +f.blocks, flats: +f.flats, contact: f.contact.trim(), phone: f.phone.trim(), email: f.email.trim(), residents: +f.residents, status: 'New', at: Store.iso(new Date()) });
      Store.notify('admin', null, 'New partnership enquiry', `${f.society} (${f.flats} flats) wants to partner.`, null, 'building-2');
      Store.save(); form.reset(); UI.setBtnLoading(btn, false);
      UI.toast('Thank you! Your enquiry has been sent to our partnerships team.');
    }, 700);
  });
})();
