/* ==========================================================================
   storage.js  -  single LocalStorage "database" shared by every role.
   Customer, Admin and Employee pages all read/write through window.Store.
   DEMO ONLY: no real security. See README for production requirements.
   ========================================================================== */
(function () {
  const KEY = 'sparkbath_db_v1';
  const SESSION_KEY = 'sparkbath_session_v1';
  const VERSION = 1;

  // ---- Static reference data ------------------------------------------------
  const SLOTS = [
    { id: 'm1', period: 'Morning',   label: '8:00 – 10:00 AM',   start: 8 },
    { id: 'm2', period: 'Morning',   label: '10:00 AM – 12:00 PM', start: 10 },
    { id: 'a1', period: 'Afternoon', label: '12:00 – 2:00 PM',   start: 12 },
    { id: 'a2', period: 'Afternoon', label: '2:00 – 4:00 PM',    start: 14 },
    { id: 'e1', period: 'Evening',   label: '4:00 – 6:00 PM',    start: 16 },
    { id: 'e2', period: 'Evening',   label: '6:00 – 8:00 PM',    start: 18 }
  ];

  const STATUS = {
    pending:    { label: 'Pending Admin Approval', short: 'Pending' },
    approved:   { label: 'Approved', short: 'Approved' },
    assigned:   { label: 'Employee Assigned', short: 'Assigned' },
    ontheway:   { label: 'On the Way', short: 'On the Way' },
    inprogress: { label: 'In Progress', short: 'In Progress' },
    completed:  { label: 'Completed', short: 'Completed' },
    rejected:   { label: 'Rejected', short: 'Rejected' },
    cancelled:  { label: 'Cancelled', short: 'Cancelled' }
  };
  const FLOW = ['pending', 'approved', 'assigned', 'ontheway', 'inprogress', 'completed'];

  // Service catalogue (descriptive data). Prices live in db.pricing.
  const SERVICES = [
    { id: 'standard', name: 'Standard Bathroom Cleaning', short: 'Everyday refresh for sink, toilet, floor and fittings.', icon: 'sparkles', grad: 'g-teal', baseMins: 60, extraMins: 40, popular: true,
      included: ['Toilet seat & bowl scrub', 'Washbasin & tap polish', 'Floor mopping & drain wipe', 'Mirror & glass wipe-down'] },
    { id: 'deep', name: 'Deep Bathroom Cleaning', short: 'Descaling, grout scrubbing and hard-water stain removal.', icon: 'shower-head', grad: 'g-blue', baseMins: 105, extraMins: 70, popular: true,
      included: ['Everything in Standard', 'Wall & floor tile scrubbing', 'Hard-water stain removal', 'Exhaust fan & fixture detailing'] },
    { id: 'intensive', name: 'Intensive Bathroom Cleaning', short: 'Heavy-duty restoration for neglected or stained bathrooms.', icon: 'flame', grad: 'g-navy', baseMins: 150, extraMins: 90,
      included: ['Everything in Deep', 'Acid-free heavy stain treatment', 'Grout line restoration', 'Anti-bacterial finishing coat'] },
    { id: 'movein', name: 'Move-in Bathroom Cleaning', short: 'Spotless start for a new home, ready before you unpack.', icon: 'home', grad: 'g-violet', baseMins: 135, extraMins: 80,
      included: ['Paint & cement residue removal', 'Deep tile & fitting cleaning', 'Cabinet & shelf wipe', 'Final sanitising & shine'] },
    { id: 'tile', name: 'Bathroom Tile & Floor Scrubbing', short: 'Machine-assisted scrubbing for tiles, grout and floors.', icon: 'grid-3x3', grad: 'g-amber', baseMins: 60, extraMins: 40,
      included: ['Floor & wall tile scrubbing', 'Grout line cleaning', 'Anti-skid floor care', 'Drain & corner detailing'] },
    { id: 'toilet', name: 'Toilet & Washbasin Cleaning', short: 'Quick, focused clean for the two most-used fixtures.', icon: 'droplets', grad: 'g-green', baseMins: 40, extraMins: 25,
      included: ['Toilet bowl & seat scrub', 'Flush tank exterior wipe', 'Washbasin & tap descale', 'Counter & mirror wipe'] },
    { id: 'disinfect', name: 'Bathroom Disinfection', short: 'Hospital-grade, residue-free sanitising for every surface.', icon: 'shield-check', grad: 'g-rose', baseMins: 45, extraMins: 30,
      included: ['Fogging / spray disinfection', 'High-touch point sanitising', 'Door handle & switch wipe', 'Safe for kids & pets'] }
  ];

  const DEFAULT_PRICING = {
    packages: { 1: 399, 2: 749, 3: 1049, 4: 1299 },   // DEMO prices (₹)
    extraBathroom: 299,                                 // per bathroom beyond 4
    serviceAdd: { standard: 0, deep: 200, intensive: 400, movein: 300, tile: 100, toilet: -180, disinfect: -120 }, // per bathroom
    conditionAdd: { normal: 0, moderate: 60, heavy: 150 },                                                         // per bathroom
    weekendCharge: 49,
    monthly: { perBathroom: 1199, visits: 4 },
    promos: [
      { code: 'SPARK10', type: 'pct', value: 10, active: true, desc: '10% off' },
      { code: 'FRESH50', type: 'flat', value: 50, active: true, desc: '₹50 off' }
    ],
    offerBanner: 'Launch offer: use SPARK10 for 10% off your first cleaning'
  };

  // ---- helpers --------------------------------------------------------------
  const pad = n => String(n).padStart(2, '0');
  const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const addDays = (n) => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + n); return iso(d); };
  const uid = (p) => p + '_' + Math.random().toString(36).slice(2, 9);
  const nowISO = () => new Date().toISOString();

  function svgPhoto(label, c1, c2) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="320"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient></defs><rect width="320" height="320" fill="url(#g)"/><g fill="rgba(255,255,255,.35)"><rect x="30" y="40" width="80" height="80" rx="6"/><rect x="120" y="40" width="80" height="80" rx="6"/><rect x="210" y="40" width="80" height="80" rx="6"/><rect x="30" y="130" width="80" height="80" rx="6"/><rect x="120" y="130" width="80" height="80" rx="6"/><rect x="210" y="130" width="80" height="80" rx="6"/></g><text x="160" y="280" font-family="Arial" font-size="26" font-weight="700" fill="#fff" text-anchor="middle">${label}</text></svg>`;
    return 'data:image/svg+xml;utf8,' + encodeURIComponent(svg);
  }

  // ---- seed data ------------------------------------------------------------
  function seed() {
    const employees = [
      { id: 'emp_1', name: 'Ravi Kumar', phone: '9840011001', email: 'ravi@sparkbath.demo', password: 'demo123', area: 'Block A & B', joined: '2024-02-10', duty: 'on' },
      { id: 'emp_2', name: 'Meena Selvam', phone: '9840011002', email: 'meena@sparkbath.demo', password: 'demo123', area: 'Block C', joined: '2024-05-21', duty: 'on' },
      { id: 'emp_3', name: 'Imran Sheikh', phone: '9840011003', email: 'imran@sparkbath.demo', password: 'demo123', area: 'Towers 1–3', joined: '2024-08-02', duty: 'on' },
      { id: 'emp_4', name: 'Lakshmi Devi', phone: '9840011004', email: 'lakshmi@sparkbath.demo', password: 'demo123', area: 'Villa wing', joined: '2025-01-15', duty: 'off' }
    ];
    const customers = [
      { id: 'cus_1', name: 'Priya Sharma', phone: '9876500001', email: 'priya@demo.in', password: 'demo123', createdAt: addDays(-40) },
      { id: 'cus_2', name: 'Arun Menon', phone: '9876500002', email: 'arun@demo.in', password: 'demo123', createdAt: addDays(-25) },
      { id: 'cus_3', name: 'Kavya Reddy', phone: '9876500003', email: 'kavya@demo.in', password: 'demo123', createdAt: addDays(-12) }
    ];
    const societies = [
      { id: 'soc_1', name: 'Green Meadows Residency', address: '12, Lake View Road, Velachery', location: 'Chennai', blocks: ['Block A', 'Block B', 'Block C'], flats: 240, contractBathrooms: 480, contactName: 'Mr. S. Narayanan', contactPhone: '9840022001', contactEmail: 'secretary@greenmeadows.demo', contractType: 'Yearly', contractStart: addDays(-60), contractEnd: addDays(305), discountPct: 12, status: 'Active' },
      { id: 'soc_2', name: 'Lakeview Towers', address: '45, OMR, Sholinganallur', location: 'Chennai', blocks: ['Tower 1', 'Tower 2', 'Tower 3'], flats: 360, contractBathrooms: 720, contactName: 'Mrs. Anitha Rao', contactPhone: '9840022002', contactEmail: 'office@lakeviewtowers.demo', contractType: 'Monthly', contractStart: addDays(-20), contractEnd: addDays(10), discountPct: 8, status: 'Active' },
      { id: 'soc_3', name: 'Sunrise Heights', address: '8, Anna Nagar West Extn', location: 'Chennai', blocks: ['Wing A', 'Wing B'], flats: 120, contractBathrooms: 240, contactName: 'Mr. Joseph D.', contactPhone: '9840022003', contactEmail: 'rwa@sunriseheights.demo', contractType: 'Yearly', contractStart: addDays(20), contractEnd: addDays(385), discountPct: 10, status: 'Upcoming' }
    ];

    const mk = (o) => Object.assign({ history: [], before: [], after: [], promo: '', plan: 'one-time', instructions: '', createdAt: nowISO() }, o);
    const h = (status, daysAgo, by, note) => ({ status, at: new Date(Date.now() - daysAgo * 864e5).toISOString(), by, note: note || '' });
    const cp = (c) => ({ customerId: c.id, customer: { name: c.name, phone: c.phone, email: c.email } });

    const bookings = [
      mk({ id: 'SB-240901-1001', ...cp(customers[0]), societyId: 'soc_1', society: societies[0].name, address: societies[0].address, block: 'Block A', floor: '4', door: 'A-402', service: 'deep', bathrooms: 2, condition: 'moderate', date: addDays(-6), slot: 'm2', total: 1317, price: { total: 1317 }, status: 'completed', employeeId: 'emp_1', acceptedAt: addDays(-7), arrivedAt: addDays(-6), startedAt: addDays(-6), completedAt: addDays(-6), completionNotes: 'Heavy limescale on shower glass removed. Customer asked to repeat in 2 months.', before: [svgPhoto('Before', '#8b7355', '#5b4a35')], after: [svgPhoto('After', '#2dd4bf', '#0f766e')], customerConfirmedAt: addDays(-6), reviewId: 'rev_1', createdAt: new Date(Date.now() - 8 * 864e5).toISOString(),
        history: [h('pending', 8, 'Customer'), h('approved', 7.5, 'Admin'), h('assigned', 7.4, 'Admin', 'Ravi Kumar'), h('ontheway', 6, 'Employee'), h('inprogress', 6, 'Employee'), h('completed', 6, 'Employee')] }),
      mk({ id: 'SB-240902-1002', ...cp(customers[0]), societyId: 'soc_1', society: societies[0].name, address: societies[0].address, block: 'Block A', floor: '4', door: 'A-402', service: 'standard', bathrooms: 2, condition: 'normal', date: addDays(-2), slot: 'a1', total: 659, price: { total: 659 }, status: 'completed', employeeId: 'emp_2', acceptedAt: addDays(-3), arrivedAt: addDays(-2), startedAt: addDays(-2), completedAt: addDays(-2), completionNotes: 'All fixtures cleaned. Drain deodorised.', before: [svgPhoto('Before', '#a39274', '#6b5d42')], after: [svgPhoto('After', '#5eead4', '#0d9488')], createdAt: new Date(Date.now() - 4 * 864e5).toISOString(),
        history: [h('pending', 4, 'Customer'), h('approved', 3.5, 'Admin'), h('assigned', 3.4, 'Admin', 'Meena Selvam'), h('ontheway', 2, 'Employee'), h('inprogress', 2, 'Employee'), h('completed', 2, 'Employee')] }),
      mk({ id: 'SB-240903-1003', ...cp(customers[1]), societyId: 'soc_2', society: societies[1].name, address: societies[1].address, block: 'Tower 2', floor: '11', door: '1104', service: 'standard', bathrooms: 3, condition: 'normal', date: addDays(0), slot: 'a2', total: 967, price: { total: 967 }, status: 'assigned', employeeId: 'emp_1', instructions: 'Please call at the gate. Dog at home, friendly.', createdAt: new Date(Date.now() - 2 * 864e5).toISOString(),
        history: [h('pending', 2, 'Customer'), h('approved', 1.5, 'Admin'), h('assigned', 1.4, 'Admin', 'Ravi Kumar')] }),
      mk({ id: 'SB-240904-1004', ...cp(customers[2]), societyId: 'soc_1', society: societies[0].name, address: societies[0].address, block: 'Block C', floor: '2', door: 'C-203', service: 'intensive', bathrooms: 1, condition: 'heavy', date: addDays(1), slot: 'm1', total: 833, price: { total: 833 }, status: 'approved', createdAt: new Date(Date.now() - 1 * 864e5).toISOString(),
        history: [h('pending', 1, 'Customer'), h('approved', 0.5, 'Admin')] }),
      mk({ id: 'SB-240905-1005', ...cp(customers[1]), societyId: 'soc_2', society: societies[1].name, address: societies[1].address, block: 'Tower 2', floor: '11', door: '1104', service: 'disinfect', bathrooms: 3, condition: 'normal', date: addDays(2), slot: 'e1', total: 740, price: { total: 740 }, status: 'pending', createdAt: new Date(Date.now() - 3 * 36e5).toISOString(), history: [h('pending', 0.1, 'Customer')] }),
      mk({ id: 'SB-240906-1006', ...cp(customers[2]), societyId: 'soc_1', society: societies[0].name, address: societies[0].address, block: 'Block C', floor: '2', door: 'C-203', service: 'movein', bathrooms: 2, condition: 'moderate', date: addDays(3), slot: 'm2', total: 1590, price: { total: 1590 }, status: 'pending', instructions: 'Newly handed over flat, builder dust everywhere.', createdAt: new Date(Date.now() - 1 * 36e5).toISOString(), history: [h('pending', 0.05, 'Customer')] }),
      mk({ id: 'SB-240907-1007', ...cp(customers[0]), societyId: 'soc_1', society: societies[0].name, address: societies[0].address, block: 'Block A', floor: '4', door: 'A-402', service: 'standard', bathrooms: 1, condition: 'normal', date: addDays(-9), slot: 'e1', total: 399, price: { total: 399 }, status: 'cancelled', createdAt: new Date(Date.now() - 12 * 864e5).toISOString(), history: [h('pending', 12, 'Customer'), h('cancelled', 11, 'Customer', 'Customer cancelled')] })
    ];

    const reviews = [
      { id: 'rev_1', bookingId: 'SB-240901-1001', customerId: 'cus_1', employeeId: 'emp_1', name: 'Priya S.', society: 'Green Meadows Residency', overall: 5, quality: 5, behaviour: 5, punctuality: 4, text: 'The tiles look brand new! Ravi arrived on time, was polite and finished in under 2 hours. Booking through our society app was so easy.', at: addDays(-5) },
      { id: 'rev_2', bookingId: 'seed', customerId: 'seed', employeeId: 'emp_2', name: 'Rohit M.', society: 'Lakeview Towers', overall: 5, quality: 5, behaviour: 5, punctuality: 5, text: 'Transparent pricing and no haggling. The hard-water stains on the shower glass are finally gone.', at: addDays(-14) },
      { id: 'rev_3', bookingId: 'seed', customerId: 'seed', employeeId: 'emp_3', name: 'Deepa N.', society: 'Sunrise Heights', overall: 4, quality: 4, behaviour: 5, punctuality: 4, text: 'Very professional team. Before/after photos gave me confidence. Would like more evening slots.', at: addDays(-20) },
      { id: 'rev_4', bookingId: 'seed', customerId: 'seed', employeeId: 'emp_1', name: 'Suresh K.', society: 'Green Meadows Residency', overall: 5, quality: 5, behaviour: 4, punctuality: 5, text: 'Our whole block signed up after the first campaign. The society discount makes it a no-brainer.', at: addDays(-28) },
      { id: 'rev_5', bookingId: 'seed', customerId: 'seed', employeeId: 'emp_2', name: 'Fatima A.', society: 'Lakeview Towers', overall: 5, quality: 5, behaviour: 5, punctuality: 5, text: 'Same cleaner every month - she knows exactly how we like it. Great consistency.', at: addDays(-33) }
    ];

    const enquiries = [
      { id: 'enq_1', society: 'Palm Grove Apartments', location: 'Adyar, Chennai', blocks: 4, flats: 180, contact: 'Ms. Radha Iyer', phone: '9840033001', email: 'radha@palmgrove.demo', residents: 60, status: 'New', at: addDays(-1) },
      { id: 'enq_2', society: 'Orchid Enclave', location: 'Porur, Chennai', blocks: 2, flats: 90, contact: 'Mr. Vikram Shah', phone: '9840033002', email: 'vikram@orchid.demo', residents: 35, status: 'Contacted', at: addDays(-6) }
    ];

    const notifications = [
      { id: uid('n'), role: 'admin', userId: null, title: 'New booking request', text: 'SB-240906-1006 from Kavya Reddy needs approval.', bookingId: 'SB-240906-1006', at: new Date(Date.now() - 36e5).toISOString(), read: false, icon: 'calendar-plus' },
      { id: uid('n'), role: 'customer', userId: 'cus_1', title: 'Service completed', text: 'Your cleaning SB-240902-1002 is complete. Confirm and rate your experience.', bookingId: 'SB-240902-1002', at: new Date(Date.now() - 2 * 864e5).toISOString(), read: false, icon: 'badge-check' },
      { id: uid('n'), role: 'employee', userId: 'emp_1', title: 'New job assigned', text: 'SB-240903-1003 at Lakeview Towers, Tower 2 – today 2:00 PM.', bookingId: 'SB-240903-1003', at: new Date(Date.now() - 864e5).toISOString(), read: false, icon: 'briefcase' }
    ];

    return { version: VERSION, pricing: JSON.parse(JSON.stringify(DEFAULT_PRICING)), employees, customers, societies, bookings, reviews, enquiries, notifications };
  }

  // ---- core -----------------------------------------------------------------
  let cache = null;
  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) { const d = JSON.parse(raw); if (d && d.version === VERSION) return d; }
    } catch (e) { /* fall through to seed */ }
    const d = seed();
    try { localStorage.setItem(KEY, JSON.stringify(d)); } catch (e) { /* storage blocked */ }
    return d;
  }
  function db() { if (!cache) cache = load(); return cache; }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(db())); return true; }
    catch (e) { console.warn('LocalStorage save failed', e); window.dispatchEvent(new CustomEvent('sb:error', { detail: 'Storage is full. Try smaller photos or reset demo data.' })); return false; }
  }
  window.addEventListener('storage', (e) => {
    if (e.key === KEY) { cache = null; window.dispatchEvent(new CustomEvent('sb:update')); }
  });

  const Store = {
    SLOTS, STATUS, FLOW, SERVICES, defaultPricing: DEFAULT_PRICING,
    uid, iso, addDays, svgPhoto,
    get db() { return db(); },
    save,
    reset() { cache = seed(); save(); localStorage.removeItem(SESSION_KEY); },
    slot: (id) => SLOTS.find(s => s.id === id),
    service: (id) => SERVICES.find(s => s.id === id),
    employee: (id) => db().employees.find(e => e.id === id),
    customer: (id) => db().customers.find(c => c.id === id),
    society: (id) => db().societies.find(s => s.id === id),
    booking: (id) => db().bookings.find(b => b.id === id),

    // sessions (demo auth)
    session() { try { return JSON.parse(localStorage.getItem(SESSION_KEY)); } catch (e) { return null; } },
    login(role, id) { localStorage.setItem(SESSION_KEY, JSON.stringify({ role, id, at: Date.now() })); },
    logout() { localStorage.removeItem(SESSION_KEY); },
    currentUser() {
      const s = this.session(); if (!s) return null;
      if (s.role === 'admin') return { id: 'admin', name: 'Varun', role: 'admin', email: 'Varun' };
      const u = s.role === 'customer' ? this.customer(s.id) : this.employee(s.id);
      return u && !u.blocked ? Object.assign({ role: s.role }, u) : null;
    },
    authenticate(role, email, password) {
      email = (email || '').trim().toLowerCase();
      if (role === 'admin') return (email === 'varun' && password === 'demo@123') ? { id: 'admin' } : null;
      const list = role === 'customer' ? db().customers : db().employees;
      const u = list.find(u => ((u.email || '').toLowerCase() === email || u.phone === email) && u.password === password) || null;
      return u && u.blocked ? { blocked: true } : u;
    },
    register({ name, phone, email, password }) {
      const d = db();
      if (d.customers.some(c => c.phone === phone)) return { error: 'This mobile number is already registered. Please sign in.' };
      if (d.customers.some(c => (c.email || '').toLowerCase() === email.toLowerCase())) return { error: 'This email is already registered. Please sign in.' };
      const user = { id: uid('cus'), name, phone, email, password, createdAt: iso(new Date()) };
      d.customers.push(user); save(); return { user };
    },

    // bookings
    newBookingId() {
      const d = new Date(); const base = `SB-${String(d.getFullYear()).slice(2)}${pad(d.getMonth() + 1)}${pad(d.getDate())}-`;
      let id; do { id = base + Math.floor(1000 + Math.random() * 9000); } while (this.booking(id));
      return id;
    },
    log(b, status, by, note) { b.history.push({ status, at: nowISO(), by, note: note || '' }); },
    setStatus(b, status, by, note) { b.status = status; this.log(b, status, by, note); },

    durationMins(b) { const s = this.service(b.service); return s.baseMins + (Math.max(1, b.bathrooms) - 1) * s.extraMins; },
    // Does employee have a job overlapping the given window?
    conflict(empId, date, slotId, mins, excludeId) {
      const st = this.slot(slotId).start * 60, en = st + mins;
      return db().bookings.find(b => b.employeeId === empId && b.id !== excludeId && b.date === date &&
        ['assigned', 'ontheway', 'inprogress', 'approved'].includes(b.status) && (() => {
          const bs = this.slot(b.slot).start * 60, be = bs + this.durationMins(b);
          return st < be && bs < en;
        })()) || null;
    },
    empStats(empId) {
      const done = db().bookings.filter(b => b.employeeId === empId && b.status === 'completed');
      const revs = db().reviews.filter(r => r.employeeId === empId);
      const avg = revs.length ? revs.reduce((a, r) => a + r.overall, 0) / revs.length : 0;
      return { completed: done.length, rating: avg, reviews: revs.length };
    },
    platformRating() {
      const r = db().reviews; return { avg: r.length ? r.reduce((a, x) => a + x.overall, 0) / r.length : 0, count: r.length };
    },

    // notifications
    notify(role, userId, title, text, bookingId, icon) {
      db().notifications.unshift({ id: uid('n'), role, userId: userId || null, title, text, bookingId: bookingId || null, at: nowISO(), read: false, icon: icon || 'bell' });
      if (db().notifications.length > 200) db().notifications.length = 200;
    },
    notificationsFor(role, userId) {
      return db().notifications.filter(n => n.role === role && (role === 'admin' || n.userId === userId));
    }
  };
  window.Store = Store;
})();
