import { login, signup, logout, getUser, getSettings, handleAuthCallback, requestPasswordRecovery, updateUser, acceptInvite } from 'https://esm.sh/@netlify/identity@2.0.1?bundle';
const $ = id => document.getElementById(id);
let inviteToken;
const status = message => { $('status').textContent = message; };
const busy = value => document.querySelectorAll('button').forEach(button => { button.disabled = value; });
async function enterStudio() {
  const response = await fetch('/api/owner/products', { cache: 'no-store' });
  if (response.status === 401) { await logout(); throw new Error('This account does not have owner access. Verify your owner email and sign in again.'); }
  if (!response.ok) throw new Error('The studio is temporarily unavailable. Please try again.');
  location.replace('/owner');
}
async function run(action) {
  busy(true); status('Working…');
  try { await action(); }
  catch (error) { status(error.status === 400 || error.status === 401 ? 'Sign-in failed. Check your details and confirm your email if this is your first login.' : error.message || 'Unable to sign in. Please try again.'); }
  finally { busy(false); }
}
$('loginForm').addEventListener('submit', event => { event.preventDefault(); run(async () => { await login($('email').value.trim(), $('password').value); await enterStudio(); }); });
$('register').addEventListener('click', () => {
  if (!$('loginForm').reportValidity()) return;
  run(async () => {
    const settings = await getSettings();
    if (settings.autoconfirm) throw new Error('Email verification is required for owner setup. Registration is unavailable until email confirmation is enabled.');
    await signup($('email').value.trim(), $('password').value);
    $('password').value = '';
    status('Check your owner email for the confirmation link. After confirming, return here to sign in.');
  });
});
$('recover').addEventListener('click', () => {
  if (!$('email').reportValidity() || !$('email').value) return;
  run(async () => { await requestPasswordRecovery($('email').value.trim()); status('If the account exists, a password reset link is on its way. Check your email.'); });
});
$('resetForm').addEventListener('submit', event => { event.preventDefault(); run(async () => {
  if (inviteToken) await acceptInvite(inviteToken, $('newPassword').value);
  else await updateUser({ password: $('newPassword').value });
  $('newPassword').value = '';
  await enterStudio();
}); });
run(async () => {
  $('fallback').hidden = true;
  const callback = await handleAuthCallback();
  if (callback) history.replaceState(null, '', location.pathname);
  if (callback?.type === 'recovery' || callback?.type === 'invite') {
    inviteToken = callback.token;
    $('loginForm').hidden = true; $('resetForm').hidden = false; status('Choose a new password for your owner account.'); return;
  }
  if (await getUser()) { await enterStudio(); return; }
  status('');
});
