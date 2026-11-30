/* login.js - demo role selector + one-click access */
(function () {
  const { $, $$, ic, icons } = UI;
  const params = new URLSearchParams(location.search);
  let role = params.get('role') || 'customer';
  const next = params.get('next');

  const ROLES = {
    customer: { name: 'Customer', icon: 'home', grad: 'g-teal', desc: 'Book cleanings, track your cleaner, confirm completion and leave reviews.', email: 'priya@demo.in', pw: 'demo123', user: () => Store.db.customers[0] },
    admin: { name: 'Admin', icon: 'shield', grad: 'g-navy', desc: 'Approve bookings, assign employees, manage pricing, contracts and reviews.', email: 'admin@sparkbath.demo', pw: 'admin123', user: () => ({ id: 'admin' }) },
    employee: { name: 'Employee', icon: 'hard-hat', grad: 'g-violet', desc: 'Mobile-friendly job list: accept jobs, upload before/after photos, complete.', email: 'ravi@sparkbath.demo', pw: 'demo123', user: () => Store.db.employees[0] }
  };

  function go(r, id) {
    Store.login(r, id);
    UI.toast('Signed in as demo ' + ROLES[r].name);
    setTimeout(() => location.href = next && next.indexOf('//') < 0 ? (r === 'admin' ? 'admin/' : r === 'employee' ? 'employee/' : '') + next.replace(/^.*\//, '') : Auth.homeFor(r), 350);
  }

  function render() {
    $('#roles').innerHTML = Object.entries(ROLES).map(([k, r]) => `
      <div class="role-card ${k === role ? 'sel' : ''}" data-role="${k}" tabindex="0" role="button">
        <div class="ri ${r.grad}">${ic(r.icon)}</div><h3 style="margin:0">${r.name}</h3><p>${r.desc}</p>
        <div class="cred">${r.email}<br>${r.pw}</div>
        <button class="btn btn-primary btn-sm" data-one="${k}">${ic('zap')} One-click demo as ${r.name}</button>
      </div>`).join('');
    const r = ROLES[role];
    $('#formTitle').textContent = 'Sign in as ' + r.name;
    const f = $('#loginForm'); f.email.value = r.email; f.password.value = r.pw;
    icons();
    $$('.role-card').forEach(c => {
      c.onclick = (e) => { if (e.target.closest('[data-one]')) return; role = c.dataset.role; render(); };
      c.onkeydown = (e) => { if (e.key === 'Enter') { role = c.dataset.role; render(); } };
    });
    $$('[data-one]').forEach(b => b.onclick = (e) => { e.stopPropagation(); const k = b.dataset.one; go(k, ROLES[k].user().id); });
  }
  render();

  $('#pwEye').onclick = () => {
    const inp = $('#loginForm').password, show = inp.type === 'password';
    inp.type = show ? 'text' : 'password';
    const b = $('#pwEye'); b.setAttribute('aria-pressed', show); b.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
    b.innerHTML = ic(show ? 'eye-off' : 'eye'); icons();
  };

  $('#loginForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const f = e.target; const u = Store.authenticate(role, f.email.value, f.password.value);
    if (!u) { UI.toast('Invalid demo credentials. Use the pre-filled values.', 'error'); return; }
    go(role, u.id);
  });
})();
