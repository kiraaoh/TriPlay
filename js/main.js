const nickname = document.getElementById('nickname');
const themeButton = document.getElementById('theme');
const muteButton = document.getElementById('mute');
const screens = document.querySelectorAll('.screen');
const nicknameError = document.getElementById('nickname-error');
const codeInput = document.getElementById('room-code');
const codeStatus = document.getElementById('code-status');
const homeStatus = document.getElementById('home-status');
let theme = preferences.read('theme') === 'dark' ? 'dark' : 'light';
let muted = preferences.read('muted') === 'true';

function updatePreferences() {
  document.documentElement.dataset.theme = theme;
  themeButton.setAttribute('aria-pressed', String(theme === 'dark'));
  themeButton.firstElementChild.textContent = theme === 'dark' ? '☀️' : '🌙';
  muteButton.setAttribute('aria-pressed', String(muted));
  muteButton.firstElementChild.textContent = muted ? '🔇' : '🔊';
}

nickname.value = (preferences.read('nickname') || '').slice(0, nickname.maxLength);
nickname.addEventListener('input', () => {
  preferences.write('nickname', nickname.value);
  if (nickname.value.trim()) {
    nicknameError.hidden = true;
    nickname.removeAttribute('aria-invalid');
  }
});
themeButton.addEventListener('click', () => {
  theme = theme === 'dark' ? 'light' : 'dark';
  preferences.write('theme', theme);
  updatePreferences();
});
muteButton.addEventListener('click', () => {
  muted = !muted;
  preferences.write('muted', String(muted));
  updatePreferences();
});
updatePreferences();

function showScreen(id) {
  if (id !== 'lobby') roomInvites.close();
  for (const screen of screens) screen.hidden = screen.id !== id;
  (document.getElementById(id + '-title') || document.getElementById(id)).focus({ preventScroll: true });
  window.scrollTo(0, 0);
}

function checkNickname() {
  if (nickname.value.trim()) return true;
  nicknameError.hidden = false;
  nickname.setAttribute('aria-invalid', 'true');
  nickname.focus();
  return false;
}

function showNotice(element, message, error = false) {
  element.textContent = message;
  element.dataset.error = String(error);
}

function clearCodeStatus() {
  showNotice(codeStatus, '');
  codeInput.removeAttribute('aria-invalid');
}

document.querySelector('[data-screen="join"]').addEventListener('click', () => {
  if (!checkNickname()) return;
  clearCodeStatus();
  showScreen('join');
});
document.querySelector('[data-screen="home"]').addEventListener('click', () => {
  roomInvites.resetIncoming();
  clearCodeStatus();
  showNotice(homeStatus, '');
  showScreen('home');
});

codeInput.addEventListener('beforeinput', (event) => {
  if (event.inputType === 'insertText' && event.data && /[^0-9]/.test(event.data)) {
    event.preventDefault();
  }
});
codeInput.addEventListener('input', () => {
  const digits = codeInput.value.replace(/[^0-9]/g, '').slice(0, 4);
  if (codeInput.value !== digits) codeInput.value = digits;
  clearCodeStatus();
});



const confirmation = document.getElementById('room-confirm');

function confirmRoomAction(question, label) {
  if (typeof confirmation.showModal !== 'function') return Promise.resolve(window.confirm(question));
  if (confirmation.open) return Promise.resolve(false);
  document.getElementById('room-confirm-title').textContent = question;
  confirmation.querySelector('[value="confirm"]').textContent = label;
  confirmation.returnValue = '';
  return new Promise((resolve) => {
    confirmation.addEventListener('close', () => resolve(confirmation.returnValue === 'confirm'), { once: true });
    confirmation.showModal();
  });
}

// Prefer the device orientation to the shape of the keyboard-reduced viewport.
function updateDeviceOrientation() {
  const type = window.screen.orientation?.type;
  if (type) document.body.dataset.deviceOrientation = type.split('-')[0];
  else if (typeof window.orientation === 'number') {
    document.body.dataset.deviceOrientation = Math.abs(window.orientation) === 90 ? 'landscape' : 'portrait';
  }
}

window.screen.orientation?.addEventListener?.('change', updateDeviceOrientation);
window.addEventListener('orientationchange', updateDeviceOrientation);
updateDeviceOrientation();
