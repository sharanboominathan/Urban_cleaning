/* services.js - service cards with live bathroom-count pricing */
(function () {
  const { $, $$, esc, ic, icons } = UI;
  UI.mountPublic('services');
  const sel = $('#allBaths');
  const dur = (s, n) => { const m = s.baseMins + (n - 1) * s.extraMins; const h = Math.floor(m / 60), r = m % 60; return (h ? h + ' hr ' : '') + (r ? r + ' min' : ''); };

  function render() {
    const n = +sel.value;
    $('#svcGrid').innerHTML = Store.SERVICES.map(s => {
      const price = Pricing.calc({ service: s.id, bathrooms: n, condition: 'normal' }).total;
      return `<article class="card svc-card hover-lift" data-id="${s.id}">
        <div class="svc-media ${s.grad}">${s.popular ? '<span class="chip">Popular</span>' : ''}<i data-lucide="${s.icon}" class="big"></i></div>
        <div class="svc-body"><h3 style="margin:0">${esc(s.name)}</h3><p class="muted text-sm" style="margin:0">${esc(s.short)}</p>
          <div class="svc-meta"><span class="svc-price" data-p>${Pricing.inr(price)} <small>starting · ${n} bath${n > 1 ? 's' : ''}</small></span><span>${ic('clock')} ${dur(s, n)}</span></div>
          <ul class="included">${s.included.slice(0, 3).map(i => `<li>${ic('check')}${esc(i)}</li>`).join('')}</ul>
          <div class="svc-actions"><button class="btn btn-outline btn-sm" data-details="${s.id}">View details</button><a class="btn btn-primary btn-sm" href="booking.html?service=${s.id}&bathrooms=${n}">Book now</a></div></div></article>`;
    }).join('');
    icons();
    $$('[data-details]').forEach(b => b.onclick = () => details(b.dataset.details));
  }
  function details(id) {
    const s = Store.service(id), n = +sel.value;
    const price = Pricing.calc({ service: id, bathrooms: n, condition: 'normal' });
    UI.modal({ title: s.name, html: `<div class="svc-media ${s.grad}" style="height:120px;border-radius:14px;margin-bottom:16px"><i data-lucide="${s.icon}" class="big"></i></div>
      <p>${esc(s.short)}</p><h4 style="margin-top:14px">What's included</h4><ul class="included" style="margin-bottom:16px">${s.included.map(i => `<li>${ic('check')}${esc(i)}</li>`).join('')}</ul>
      <div class="detail-list"><div><span>Estimated duration (${n} bath${n > 1 ? 's' : ''})</span><b>${dur(s, n)}</b></div><div><span>Starting price</span><b>${Pricing.inr(price.total)} <span class="demo-pill">demo</span></b></div></div>
      <p class="text-xs muted">Stained bathrooms, weekend slots and society discounts are applied at checkout.</p>`,
      footer: [{ label: 'Close' }, { label: 'Book now', cls: 'btn-primary', onClick: () => location.href = `booking.html?service=${id}&bathrooms=${n}` }] });
  }
  sel.onchange = render; render();
  window.addEventListener('sb:update', render);
})();
