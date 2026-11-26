const roomInvites = (() => {
  const panel = document.getElementById('room-invites');
  const dialog = document.getElementById('invite-qr-dialog');
  const linkField = document.getElementById('invite-url');
  const status = document.getElementById('invite-status');
  const enlarge = document.getElementById('invite-enlarge');
  const confirmField = document.getElementById('invite-nickname-field');
  const inviteNickname = document.getElementById('invite-nickname');
  const validCode = /^[1-9][0-9]{3}$/;
  let inviteUrl = '';

  function clearIncoming() {
    const url = new URL(location.href);
    if (!url.searchParams.has('room')) return;
    url.searchParams.delete('room');
    window.history.replaceState(window.history.state, '', url);
  }

  function resetIncoming() {
    if (!confirmField.hidden) codeInput.value = '';
    confirmField.hidden = true;
    inviteNickname.value = '';
    inviteNickname.removeAttribute('aria-invalid');
    clearIncoming();
  }

  function openIncoming() {
    const codes = new URL(location.href).searchParams.getAll('room');
    if (!codes.length) return;
    const valid = codes.length === 1 && validCode.test(codes[0]);
    codeInput.value = valid ? codes[0] : '';
    inviteNickname.value = nickname.value;
    confirmField.hidden = false;
    showNotice(codeStatus, valid ? 'Confirm your nickname to join the invited room.'
      : 'That invitation has an invalid room code. Enter a valid code to continue.', !valid);
    showScreen('join');
  }

  function nicknameForJoin() {
    if (confirmField.hidden) return checkNickname() ? nickname.value.trim() : '';
    const value = inviteNickname.value.trim();
    if (!value) {
      showNotice(codeStatus, 'Enter a nickname to continue.', true);
      inviteNickname.setAttribute('aria-invalid', 'true');
      inviteNickname.focus();
    }
    return value;
  }

  function acceptIncoming(value) {
    if (!confirmField.hidden) {
      nickname.value = value;
      preferences.write('nickname', value);
      nicknameError.hidden = true;
      nickname.removeAttribute('aria-invalid');
    }
    resetIncoming();
  }

  inviteNickname.addEventListener('input', () => {
    inviteNickname.removeAttribute('aria-invalid');
    if (codeInput.value) showNotice(codeStatus, '');
  });

  function draw(canvas, qr) {
    // The quiet zone is four modules on every side. Integer-sized modules keep edges crisp.
    const size = qr.getModuleCount();
    const unit = 12;
    canvas.width = canvas.height = (size + 8) * unit;
    const context = canvas.getContext('2d');
    context.fillStyle = '#fff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.fillStyle = '#000';
    for (let row = 0; row < size; row++) {
      for (let column = 0; column < size; column++) {
        if (qr.isDark(row, column)) context.fillRect((column + 4) * unit, (row + 4) * unit, unit, unit);
      }
    }
  }

  function close() {
    if (dialog.open) dialog.close();
  }

  function setCode(code) {
    const next = validCode.test(String(code)) ? new URL(location.pathname.replace(/\/index\.html$/, '/'), location.origin) : null;
    if (next) next.searchParams.set('room', code);
    const value = next?.href || '';
    if (value === inviteUrl) return;
    close();
    panel.open = false;
    inviteUrl = value;
    panel.hidden = !value;
    linkField.value = value;
    linkField.hidden = true;
    showNotice(status, '');
    if (!value) return;
    try {
      const qr = qrcode(0, 'M');
      qr.addData(value);
      qr.make();
      for (const canvas of panel.querySelectorAll('canvas')) draw(canvas, qr);
      enlarge.disabled = false;
    } catch {
      enlarge.disabled = true;
      showNotice(status, 'QR code unavailable. You can still use the invite link.', true);
    }
    document.getElementById('invite-preview').hidden = enlarge.disabled;
  }

  function selectLink(value) {
    if (inviteUrl !== value || panel.closest('[hidden]')) return;
    linkField.hidden = false;
    linkField.focus();
    linkField.select();
    linkField.setSelectionRange(0, value.length);
    showNotice(status, 'Invite link selected. Use your device’s Copy command.');
  }

  dialog.addEventListener('close', () => {
    if (!dialog.open && panel.open && !panel.closest('[hidden]')) enlarge.focus({ preventScroll: true });
  });

  enlarge.addEventListener('click', () => {
    if (!inviteUrl || dialog.open) return;
    if (typeof dialog.showModal === 'function') dialog.showModal();
    else selectLink(inviteUrl);
  });
  document.getElementById('invite-copy').addEventListener('click', async () => {
    const value = inviteUrl;
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      if (inviteUrl === value) showNotice(status, 'Invite link copied.');
    } catch {
      selectLink(value);
    }
  });
  document.getElementById('invite-share').addEventListener('click', async () => {
    const value = inviteUrl;
    if (!value) return;
    try {
      await navigator.share({ title: 'Join my TriPlay room', url: value });
    } catch (error) {
      if (error.name !== 'AbortError') selectLink(value);
    }
  });

  return { clearIncoming, resetIncoming, openIncoming, nicknameForJoin, acceptIncoming, close, setCode, inviteNickname };
})();
