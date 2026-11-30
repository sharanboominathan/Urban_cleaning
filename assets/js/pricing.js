/* ==========================================================================
   pricing.js - every customer-facing price is computed from db.pricing,
   which the admin edits on Pricing Management.
   ========================================================================== */
(function () {
  const inr = (n) => '₹' + Math.round(n).toLocaleString('en-IN');

  function cfg() { return Store.db.pricing; }

  function packagePrice(n) {
    const p = cfg();
    n = Math.max(1, +n || 1);
    if (p.packages[n] != null) return +p.packages[n];
    return +p.packages[4] + (n - 4) * +p.extraBathroom;
  }

  function isWeekend(dateStr) {
    if (!dateStr) return false;
    const d = new Date(dateStr + 'T12:00:00').getDay();
    return d === 0 || d === 6;
  }

  function findPromo(code) {
    code = (code || '').trim().toUpperCase();
    if (!code) return null;
    return cfg().promos.find(p => p.active && p.code.toUpperCase() === code) || null;
  }

  /**
   * calc({ service, bathrooms, condition, societyId, promo, plan, date })
   * returns { lines[], subtotal, additional, discount, total, promoApplied, contractPct }
   */
  function calc(o) {
    const p = cfg();
    const n = Math.max(1, +o.bathrooms || 1);
    const lines = [];
    const svc = Store.service(o.service) || Store.SERVICES[0];
    let base, additional = 0;

    if (o.plan === 'monthly') {
      base = +p.monthly.perBathroom * n;
      lines.push({ label: `Monthly plan · ${p.monthly.visits} visits × ${n} bathroom${n > 1 ? 's' : ''}`, amount: base, type: 'base' });
    } else {
      base = packagePrice(n);
      lines.push({ label: `${n} bathroom${n > 1 ? 's' : ''} package`, amount: base, type: 'base' });
      const sAdd = (+p.serviceAdd[svc.id] || 0) * n;
      if (sAdd) { lines.push({ label: `${svc.name.replace(' Bathroom', '').replace('Bathroom ', '')} ${sAdd > 0 ? 'charge' : 'adjustment'}`, amount: sAdd, type: sAdd > 0 ? 'add' : 'adj' }); additional += sAdd; }
      const cAdd = (+p.conditionAdd[o.condition || 'normal'] || 0) * n;
      if (cAdd) { lines.push({ label: `${o.condition === 'heavy' ? 'Heavy stain' : 'Moderate stain'} treatment`, amount: cAdd, type: 'add' }); additional += cAdd; }
      if (isWeekend(o.date) && +p.weekendCharge) { lines.push({ label: 'Weekend slot charge', amount: +p.weekendCharge, type: 'add' }); additional += +p.weekendCharge; }
    }

    const subtotal = Math.max(0, base + additional);
    let discount = 0, contractPct = 0, promoApplied = null;
    const soc = o.societyId ? Store.society(o.societyId) : null;
    if (soc && soc.status === 'Active' && +soc.discountPct > 0) {
      contractPct = +soc.discountPct;
      const d = Math.round(subtotal * contractPct / 100);
      discount += d; lines.push({ label: `${soc.name} contract discount (${contractPct}%)`, amount: -d, type: 'disc' });
    }
    const pr = findPromo(o.promo);
    if (pr) {
      const d = pr.type === 'pct' ? Math.round((subtotal - discount) * pr.value / 100) : Math.min(+pr.value, subtotal - discount);
      discount += d; promoApplied = pr; lines.push({ label: `Promo ${pr.code}`, amount: -d, type: 'disc' });
    }
    return { lines, base, additional, subtotal, discount, total: Math.max(0, subtotal - discount), promoApplied, contractPct };
  }

  // "Starting at" price shown on cards: 1 bathroom, normal condition, weekday
  function startingPrice(serviceId) { return calc({ service: serviceId, bathrooms: 1, condition: 'normal' }).total; }

  window.Pricing = { inr, calc, packagePrice, startingPrice, findPromo, isWeekend, cfg };
})();
