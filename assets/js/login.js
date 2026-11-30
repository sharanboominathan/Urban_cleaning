/* login.js - login for all roles + customer registration */
(function () {
  const { $, $$, icons, ic } = UI;
  const params = new URLSearchParams(location.search);
  const next = params.get('next');
  let role = ['customer', 'admin', 'employee'].includes(params.get('role')) ? params.get('role') : 'customer';
  const login = $('#loginForm'), reg = $('#regForm');

  function mode(showReg) {
    const isCust = role === 'customer';
    reg.classList.toggle('hidden', !(showReg && isCust));
    login.classList.toggle('hidden', showReg && isCust);
    $('#toReg').classList.toggle('hidden', !isCust);
    $('#empHint').classList.toggle('hidden', role !== 'employee');
    $('#idLabel').textContent = role === 'admin' ? 'Username' : role === 'employee' ? 'Email or mobile number' : 'Email or mobile number';
    const creating = showReg && isCust;
    $('#title').textContent = creating ? 'Create your account' : 'Welcome back';
    $('#sub').textContent = creating ? 'Register to book bathroom cleaning for your apartment.' : `Sign in as ${role}.`;
  }
  $$('input[name=role]').forEach(r => { r.checked = r.value === role; r.onchange = () => { role = r.value; login.reset(); mode(false); }; });
  $('#showReg').onclick = (e) => { e.preventDefault(); mode(true); };
  $('#showLogin').onclick = (e) => { e.preventDefault(); mode(false); };
  mode(params.get('mode') === 'register');

  // show/hide password
  document.addEventListener('click', (e) => {
    const b = e.target.closest('.pw-eye'); if (!b) return;
    const inp = b.parentElement.querySelector('input'), show = inp.type === 'password';
    inp.type = show ? 'text' : 'password';
    b.setAttribute('aria-label', show ? 'Hide password' : 'Show password'); b.innerHTML = ic(show ? 'eye-off' : 'eye'); icons();
  });

  function go(r, id) {
    Store.login(r, id);
    UI.toast('Signed in successfully');
    const dest = next && next.indexOf('//') < 0 && !next.startsWith('/') ? (r === 'admin' ? 'admin/' : r === 'employee' ? 'employee/' : '') + next.replace(/^.*\//, '') : Auth.homeFor(r);
    setTimeout(() => location.href = dest, 350);
  }

  login.addEventListener('submit', (e) => {
    e.preventDefault();
    const f = login.elements;
    if (!f.email.value.trim() || !f.password.value) return UI.toast('Enter your credentials.', 'error');
    const u = Store.authenticate(role, f.email.value, f.password.value);
    if (u && u.blocked) return UI.toast('Your account has been blocked by the admin. Please contact support.', 'error');
    if (!u) return UI.toast('Invalid credentials. Please try again.', 'error');
    go(role, u.id);
  });

  reg.addEventListener('submit', (e) => {
    e.preventDefault();
    const ok = UI.validate(reg, {
      name: { required: true, pattern: /^[A-Za-z .'-]{2,}$/, msg: 'Enter your full name' },
      phone: { required: true, pattern: /^[6-9]\d{9}$/, msg: 'Enter a valid 10-digit mobile number' },
      email: { required: true, pattern: /^[^@\s]+@[^@\s]+\.[^@\s]+$/, msg: 'Enter a valid email' },
      password: { required: true, pattern: /^.{6,}$/, msg: 'At least 6 characters' },
      confirm: { required: true }
    });
    if (!ok) return;
    const f = reg.elements;
    if (f.password.value !== f.confirm.value) { const w = f.confirm.closest('.field'); w.classList.add('invalid'); w.querySelector('.err').textContent = 'Passwords do not match'; return; }
    const res = Store.register({ name: f.name.value.trim(), phone: f.phone.value.trim(), email: f.email.value.trim(), password: f.password.value });
    if (res.error) return UI.toast(res.error, 'error');
    UI.toast('Account created. Welcome to SparkBath!');
    go('customer', res.user.id);
  });
})();
