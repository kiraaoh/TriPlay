function createGameScreen({ perform, refresh }) {
  const get = (id) => document.getElementById(id);
  const faces = get('dice-faces');
  const throwButton = get('dice-throw');
  const requestPanel = get('dice-approval');
  const requestTime = get('dice-approval-time');
  const restart = get('dice-restart');
  const end = get('dice-end');
  const quit = get('dice-quit');
  const forbidden = createForbiddenCard((revision, reveal) => {
    void act('triplay_tap_forbidden', { p_revision: revision, p_reveal: reveal });
  });
  const undercover = createUndercoverScreen({ act, refresh });
  const wavelength = createWavelengthScreen(act);
  const telepathy = createTelepathyScreen({ act, refresh });
  const mostLikely = createMostLikelyScreen({ act, refresh });
  const otherList = get('other-dice-list');
  const otherRows = new Map();
  const pipPositions = [[5], [1, 9], [1, 5, 9], [1, 3, 7, 9],
    [1, 3, 5, 7, 9], [1, 3, 4, 6, 7, 9]];
  let current;
  let shownNumber;
  let countdown;
  let dueRequest;
  let clockSample;
  let wakeLock;
  let requestingLock = false;

  function paintDie(element, value) {
    if (element.dataset.value === String(value)) return;
    element.dataset.value = String(value);
    const dots = (pipPositions[value - 1] || []).map((position) => {
      const dot = document.createElement('span');
      dot.className = 'die-pip';
      dot.style.gridArea = Math.ceil(position / 3) + ' / ' + ((position - 1) % 3 + 1);
      return dot;
    });
    element.replaceChildren(...dots);
  }

  function renderOtherDice(game) {
    const players = game.other_dice || [];
    const present = new Set(players.map((player) => player.id));
    for (const [id, entry] of otherRows) {
      if (!present.has(id)) {
        entry.row.remove();
        otherRows.delete(id);
      }
    }
    get('other-dice').hidden = players.length === 0;

    players.forEach((player, index) => {
      let entry = otherRows.get(player.id);
      if (!entry) {
        const row = document.createElement('li');
        const details = document.createElement('div');
        const name = document.createElement('strong');
        const status = document.createElement('small');
        const pair = document.createElement('div');
        const white = document.createElement('div');
        const black = document.createElement('div');
        const total = document.createElement('div');

        row.className = 'other-dice-row';
        pair.className = 'mini-dice';
        pair.setAttribute('aria-hidden', 'true');
        white.className = 'die die-white';
        black.className = 'die die-black';
        total.className = 'mini-total';
        details.append(name, status);
        pair.append(white, black);
        row.append(details, pair, total);
        entry = { row, name, status, pair, white, black, total };
        otherRows.set(player.id, entry);
      }

      const hasDice = Number.isInteger(player.white) && Number.isInteger(player.black);
      const result = hasDice ? [game.generation, player.white, player.black].join(':') : '';
      if (entry.name.textContent !== player.nickname) entry.name.textContent = player.nickname;
      const status = player.online ? 'Online' : 'Offline';
      if (entry.status.textContent !== status) entry.status.textContent = status;

      if (entry.result !== result) {
        paintDie(entry.white, player.white);
        paintDie(entry.black, player.black);
        entry.total.textContent = hasDice ? String(player.white + player.black) : '—';
        if (entry.result && result) animateDice(entry.pair);
        entry.result = result;
      }
      entry.row.setAttribute('aria-label', player.nickname + ', ' + status +
        (hasDice ? ', white die ' + player.white + ', black die ' + player.black +
          ', total ' + (player.white + player.black) : ', no dice yet'));

      if (otherList.children[index] !== entry.row) {
        otherList.insertBefore(entry.row, otherList.children[index] || null);
      }
    });
  }

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  function animateDice(element) {
    if (reduceMotion.matches) return;
    element.classList.remove('rolling');
    void element.offsetWidth;
    element.classList.add('rolling');
  }

  function wake() {
    if (!current || document.hidden || !navigator.wakeLock || requestingLock
      || (wakeLock && !wakeLock.released)) return;
    requestingLock = true;
    navigator.wakeLock.request('screen').then((lock) => {
      if (!current || document.hidden) return lock.release();
      wakeLock = lock;
    }).catch(() => {}).finally(() => { requestingLock = false; });
  }

  function close() {
    if (!current) return;
    current = null;
    forbidden.close();
    undercover.close();
    wavelength.close();
    mostLikely.close();
    telepathy.close();
    shownNumber = null;
    dueRequest = null;
    clockSample = null;
    clearInterval(countdown);
    get('dice-menu').open = false;
    otherRows.clear();
    otherList.replaceChildren();
    faces.classList.remove('rolling');
    if (wakeLock && !wakeLock.released) void wakeLock.release().catch(() => {});
    wakeLock = null;
  }

  function act(name, data = {}) {
    if (!current) return;
    return perform(name, { p_session: current.id, p_generation: current.generation, ...data });
  }

  function request(type) {
    get('dice-menu').open = false;
    void act('triplay_request_game', { p_type: type });
  }

  function vote(approve) {
    void act('triplay_vote_game', { p_request: current?.request?.id, p_approve: approve });
  }

  throwButton.addEventListener('click', () => {
    if (!current) return;
    if (current.number === 3) {
      void act('triplay_change_number');
    } else {
      animateDice(faces);
      void act('triplay_throw_dice');
    }
  });
  restart.addEventListener('click', () => request('restart'));
  end.addEventListener('click', () => request('end_game'));
  get('dice-approve').addEventListener('click', () => vote(true));
  get('dice-reject').addEventListener('click', () => vote(false));
  quit.addEventListener('click', async () => {
    const gameId = current?.id;
    if (await confirmRoomAction('Quit the game and leave this room?', 'Quit game') && current?.id === gameId && current) {
      void perform('triplay_leave_room');
    }
  });
  document.addEventListener('visibilitychange', wake);
  window.addEventListener('pageshow', wake);

  function render(game, code, { blocked, reconnecting, realtimeInterrupted, participant, playerId, host }) {
    const opened = !current;
    current = game;
    if (opened) wake();
    const connection = reconnecting ? 'Reconnecting…' : realtimeInterrupted ? 'Syncing periodically' : 'Connected';
    if (get('dice-connection').textContent !== connection) get('dice-connection').textContent = connection;
    if (get('dice-room-code').textContent !== String(code)) get('dice-room-code').textContent = code;

    const random = game.number === 3;
    const isForbidden = game.number === 2;
    const isUndercover = game.number === 1 || game.number === 5;
    const isWavelength = game.number === 6;
    const isTelepathy = game.number === 8;
    const isMostLikely = game.number === 7;
    const title = isTelepathy ? "🧠 Telepathy" : isMostLikely ? '👀 Most Likely To' : isWavelength ? '🌡️ Wavelength' : game.number === 5 ? '📍 Spyfall' : isUndercover ? '🕵️ Undercover' : isForbidden ? '🤐 Try Not To Do' : random ? '🔢 Random Number' : '🎲 Throw Dice';
    if (get('dice-game-title').textContent !== title) get('dice-game-title').textContent = title;
    throwButton.hidden = isForbidden || isUndercover || isWavelength || isMostLikely || isTelepathy;
    forbidden.render(game, blocked || !participant);
    undercover.render(game, { blocked, reconnecting, playerId, host });
    wavelength.render(game, { blocked, host });
    mostLikely.render(game, { blocked, reconnecting, host });
    telepathy.render(game, { blocked, reconnecting, host });
    throwButton.textContent = random ? 'Change Number' : 'Throw Dice';
    faces.hidden = random || isForbidden || isUndercover || isWavelength || isMostLikely || isTelepathy;
    get('dice-result').hidden = random || isForbidden || isUndercover || isWavelength || isMostLikely || isTelepathy;
    get('random-result').hidden = !random;
    const number = game.random_number;
    const hasNumber = Number.isInteger(number);
    if (random) {
      const caption = hasNumber ? 'Your number'
        : game.request?.status === 'pending' ? 'You’ll get a number after the current vote ends.'
        : 'Waiting for your number…';
      const value = get('random-value');
      if (get('random-caption').textContent !== caption) get('random-caption').textContent = caption;
      const text = hasNumber ? String(number) : '';
      if (value.textContent !== text) {
        value.textContent = text;
        if (shownNumber !== null && shownNumber !== undefined && hasNumber) animateDice(value);
      }
      shownNumber = number;
    }

    const white = game.dice?.white;
    const black = game.dice?.black;
    paintDie(get('die-white'), white);
    paintDie(get('die-black'), black);
    const total = white && black ? String(white + black) : '—';
    const values = white && black
      ? 'White die ' + white + ' · Black die ' + black : 'Preparing your dice…';
    if (get('dice-total').textContent !== total) get('dice-total').textContent = total;
    if (get('dice-values').textContent !== values) get('dice-values').textContent = values;

    renderOtherDice(game);

    const proposal = game.request;
    const pending = proposal?.status === 'pending';
    throwButton.disabled = blocked || !participant || (random ? !hasNumber : !game.dice);
    restart.disabled = blocked || !participant || pending;
    end.disabled = blocked || !participant || pending;
    quit.disabled = blocked;
    clearInterval(countdown);
    const naturallyFinished = isTelepathy && game.telepathy?.phase === 'telepathy_matched';
    get('dice-menu').hidden = naturallyFinished;
    requestPanel.hidden = !proposal || naturallyFinished;
    if (!proposal || naturallyFinished) return;

    get('dice-approval-title').textContent = proposal.type === 'restart'
      ? 'Restart request' : 'End-game request';
    const outcome = {
      rejected: 'The request was declined or an eligible player disconnected. Play continues.',
      expired: 'The request expired. Play continues.',
      approved: 'Everyone approved the request.'
    };
    const canVote = pending && proposal.eligible && proposal.vote === null;
    const detail = !pending ? outcome[proposal.status]
      : proposal.vote !== null ? 'Your vote is recorded. Waiting for everyone.'
      : proposal.eligible ? proposal.initiator + ' requested unanimous approval.'
      : 'Voting is limited to players connected when the request was made.';
    if (get('dice-approval-detail').textContent !== detail) get('dice-approval-detail').textContent = detail;
    get('dice-votes').hidden = !canVote;
    requestTime.hidden = !pending;
    if (!pending) return;

    if (clockSample?.id !== proposal.id || clockSample.serverTime !== game.server_time) {
      clockSample = {
        id: proposal.id,
        serverTime: game.server_time,
        deadline: performance.now() + Date.parse(proposal.expires_at) - Date.parse(game.server_time)
      };
    }
    function tick() {
      const seconds = Math.max(0, Math.ceil((clockSample.deadline - performance.now()) / 1000));
      const time = seconds + 's left to vote';
      if (requestTime.textContent !== time) requestTime.textContent = time;
      get('dice-approve').disabled = blocked || seconds === 0;
      get('dice-reject').disabled = blocked || seconds === 0;
      if (!seconds && dueRequest !== proposal.id && !reconnecting) {
        dueRequest = proposal.id;
        queueMicrotask(refresh);
      }
    }
    tick();
    countdown = setInterval(tick, 250);
  }

  return { render, close };
}

