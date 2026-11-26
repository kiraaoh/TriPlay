(() => {
  const games = [
    { name: 'Undercover', icon: '🕵️', min: 3 },
    { name: 'Try Not To Do', icon: '🤐', min: 2 },
    { name: 'Random Number', icon: '🔢', min: 2 },
    { name: 'Throw Dice', icon: '🎲', min: 2 },
    { name: 'Spyfall', icon: '🕶️', min: 3 },
    { name: 'Wavelength', icon: '📡', min: 2 },
    { name: 'Most Likely To', icon: '👉', min: 3 },
    { name: 'Telepathy', icon: '🧠', min: 2 }
  ];
  const rules = [
    'Find the Undercover player. Reveal and confirm your card, then discuss for up to three minutes. You have 60 seconds to vote for another player. Ties eliminate nobody. The innocents win by eliminating Undercover. Undercover wins when only one innocent remains.',
    'Face your phone toward the group without reading your own card. Tap to reveal your forbidden action to them. If they catch you doing it, tap to record a failure and hide your new card. Fewest failures wins, with ties shared.',
    'Everyone gets a private, unique number from 1 to 100. Tap Change Number as often as you like for a different available number. There is no score or winner.',
    'Tap Throw Dice to roll two six-sided dice whenever you like. Compare the latest totals in your room. There is no score or winner.',
    'Innocents share a location and have different roles. The spy knows only the category. Discuss for up to five minutes, then vote for 60 seconds. Eliminate the spy to win. The spy can guess once per round during discussion and wins on a correct guess or with only one innocent left. A wrong guess gives the innocents the win.',
    'The clue giver sees a hidden target from 1 to 100 and gives a typed or spoken clue. Other players lock one guess. Exact guesses score 10, and guesses within 5, 10 or 20 score 5, 3 or 1 respectively. Highest total wins.',
    'Pick another player who best fits the prompt. You have 15 seconds to cast an anonymous vote. Votes received add to each player’s total. The highest total wins, with ties shared. The host can skip a question and discard its votes.',
    'Great minds think alike. Submit one private answer of up to 50 characters in 30 seconds. In Freedom, keep connecting the latest answers until players match and win. In Category, match at least one other answer for one point. The host can start unlimited rounds. Highest total wins, ties share the win, and all-zero scores have no winner.'
  ];
  const messages = {
    invalid_code: 'Enter a four-digit code from 1000 to 9999.',
    invalid_nickname: 'Enter a nickname from 1 to 20 characters.',
    nickname_taken: 'That nickname is already in this room. Choose another.',
    room_full: 'This room is full. All 10 slots are occupied or reserved.',
    room_unavailable: 'This room is unavailable. Check the code or ask the host.',
    room_expired: 'This room has expired.',
    slot_expired: 'Your room slot expired. Join again using the room code.',
    removed: 'The host removed you from this room.',
    rate_limited: 'Too many join attempts. Wait a minute and try again.',
    no_codes_available: 'All room codes are in use. Try again shortly.',
    not_allowed: 'You can’t do that right now. Room permissions may have changed.',
    player_unavailable: 'That player is no longer in the room.',
    invalid_settings: 'Choose a listed game and rounds setting.',
    settings_changed: 'The room settings changed. Check the selection and try again.',
    select_game: 'Choose a game first.',
    player_requirement: 'The room does not meet this game’s player requirement.',
    players_not_ready: 'All participating players must be online and ready.',
    game_active: 'There is already an active game.',
    gameplay_pending: 'This server needs the latest game migrations.',
    game_changed: 'The game changed. TriPlay is refreshing your room.',
    request_pending: 'There is already a request waiting for votes.',
    request_closed: 'This request is no longer open.',
    invalid_vote: 'Choose another remaining player.',
    previous_answer: 'That answer matches a word from the previous round. Try a different one.',
    invalid_answer: 'Enter up to 50 characters with at least one letter or number.',
    answer_unavailable: 'You already submitted, or you’re waiting for the next round.',
    invalid_guess: 'Choose a valid guess for this round.',
    invalid_clue: 'Enter a clue from 1 to 120 characters.',
    guess_locked: 'Your guess is already locked.',
    already_voted: 'Your vote is already recorded.',
    card_changed: 'Your card has changed. Check it before tapping again.'
  };

  const byId = (id) => document.getElementById(id);
  const createButton = document.querySelector('[data-screen="create"]');
  const joinButton = document.querySelector('[data-screen="join"]');
  const joinForm = byId('join-form');
  const roster = byId('player-list');
  const grid = byId('game-grid');
  const readyButton = byId('toggle-ready');
  const roundsSelect = byId('planned-rounds');
  const difficultySelect = byId('forbidden-difficulty');
  const resultsScreen = byId('forbidden-results');
  const renderResults = createForbiddenResults();
  const wavelengthResults = byId('wavelength-results');
  const renderWavelengthResults = createWavelengthResults();
  const mostLikelyCategory = byId('most-likely-category');
  const mostLikelyResults = byId('most-likely-results');
  const renderMostLikelyResults = createMostLikelyResults();
  const categorySelect = byId('undercover-category');
  const undercoverResults = byId('undercover-results');
  const renderUndercoverResults = createUndercoverResults();
  const startButton = byId('start-game');
  const leaveButton = byId('leave-room');
  const lobbyNotice = byId('lobby-status');
  const reconnectOverlay = byId('reconnect-overlay');
  const reconnectTry = byId('reconnect-try');
  const reconnectMessage = byId('reconnect-message');
  const gameActionStatus = byId('game-action-status');
  const app = document.querySelector('.app');
  const history = createRoomHistory(games, ({ session }, cursor) =>
    rpc(session.client, 'triplay_room_history', {
      p_room: session.room_id, p_player: session.player_id,
      p_before: cursor?.ended_at ?? null, p_before_id: cursor?.id ?? null
    }), ({ session }) => rpc(session.client, 'triplay_player_statistics', {
      p_room: session.room_id, p_player: session.player_id
    }));
  for (const id of ['lobby-history', 'spectator-history']) {
    byId(id).addEventListener('click', () => {
      if (active?.state && !active.reconnecting) history.open(active);
    });
  }
  let resumeFocus;

  function renderHelp(id, number) {
    const help = byId(id);
    const game = games[number - 1];
    help.hidden = !game;
    if (!game || help.dataset.game === String(number)) return;
    help.dataset.game = String(number);
    help.open = false;
    help.querySelector('p').textContent = game.min + '–10 players. ' + rules[number - 1];
  }

  function renderConnection(show) {
    if (show) {
      const message = navigator.onLine ? 'TriPlay is checking your saved room slot.'
        : 'You’re offline. TriPlay will reconnect when your connection returns.';
      if (reconnectMessage.textContent !== message) reconnectMessage.textContent = message;
    }
    if (reconnectOverlay.hidden === !show) return;
    reconnectOverlay.hidden = !show;
    app.inert = show;
    document.body.classList.toggle('room-reconnecting', show);
    if (show) {
      if (confirmation.open) confirmation.close('cancel');
      resumeFocus = document.activeElement;
      byId('reconnect-title').focus();
    } else {
      const target = resumeFocus?.getClientRects().length && !resumeFocus.disabled
        ? resumeFocus : document.querySelector('.screen:not([hidden]) [tabindex="-1"]');
      target?.focus({ preventScroll: true });
      resumeFocus = null;
    }
  }

  reconnectTry.addEventListener('click', async () => {
    if (!active || reconnectTry.disabled) return;
    reconnectTry.disabled = true;
    try { await sync(active, true); } finally { reconnectTry.disabled = false; }
  });
  reconnectOverlay.addEventListener('keydown', (event) => {
    if (event.key === 'Tab') {
      event.preventDefault();
      (reconnectTry.disabled ? byId('reconnect-title') : reconnectTry).focus();
    }
  });
  const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
  const heartbeatMs = 12000;
  const finalStatuses = ['removed', 'slot_expired', 'room_expired', 'room_unavailable'];
  let active;
  let entering = false;
  const gameScreen = createGameScreen({ perform, refresh: () => {
    if (active) void sync(active, true);
  }});

  const gameButtons = games.map((game, index) => {
    const button = document.createElement('button');
    const icon = document.createElement('span');
    icon.setAttribute('aria-hidden', 'true');
    icon.textContent = game.icon;
    const name = document.createElement('strong');
    name.textContent = game.name;
    const range = document.createElement('small');
    range.textContent = game.min + '–10 players';
    button.type = 'button';
    button.disabled = true;
    button.append(icon, name, range);
    button.addEventListener('click', () => changeSettings(index + 1, Number(roundsSelect.value)));
    grid.append(button);
    return button;
  });

  function setEntering(value) {
    entering = value;
    for (const element of [createButton, joinButton, nickname, codeInput,
      roomInvites.inviteNickname, joinForm.querySelector('button'), document.querySelector('[data-screen="home"]')]) {
      element.disabled = value;
    }
  }

  function readMembership() {
    try {
      const value = JSON.parse(preferences.read('room'));
      return value && uuid.test(value.room_id) && uuid.test(value.player_id) ? value : null;
    } catch {
      return null;
    }
  }

  async function authForRoom() {
    let timeout;
    try {
      return await Promise.race([
        getTriPlayAuth(),
        new Promise((_, reject) => {
          timeout = setTimeout(() => reject(new Error('Authentication timed out')), 10000);
        })
      ]);
    } finally {
      clearTimeout(timeout);
    }
  }

  async function rpc(client, name, args) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    try {
      const { data, error } = await client.rpc(name, args).abortSignal(controller.signal);
      if (error) throw error;
      if (!data?.status) throw new Error('Missing room response');
      return data;
    } finally {
      clearTimeout(timeout);
    }
  }

  function errorMessage(error, action) {
    if (action === 'triplay_start_game' && error.code === 'PGRST202') {
      return 'The server could not find Start Game. Check that the game SQL migrations completed.';
    }
    if (error.code === 'PGRST202') return 'The lobby database update is missing. Ask the room administrator.';
    if (error.code === '42501') return 'Your session is unavailable. Reload TriPlay and try again.';
    return 'Could not reach TriPlay. Check your connection and try again.';
  }

  function isSupportedGame(number) {
    return number >= 1 && number <= 8;
  }

  function setLobbyNotice(message, error = false) {
    showNotice(isSupportedGame(active?.state?.game?.number) ? byId('dice-status') : lobbyNotice, message, error);
  }

  function stop(session, message = '', error = false) {
    if (active !== session) return;
    active = null;
    roomInvites.setCode(null);
    history.close();
    gameScreen.close();
    renderConnection(false);
    clearInterval(session.timer);
    clearTimeout(session.refreshTimer);
    if (session.channel) void session.client.removeChannel(session.channel);
    preferences.write('room', '');
    showNotice(homeStatus, message, error);
    showScreen('home');
  }

  function handleExit(session, status) {
    if (!finalStatuses.includes(status)) return false;
    stop(session, messages[status], true);
    return true;
  }

  function createMemberRow(player, state, session, host) {
    const row = document.createElement('li');
    const details = document.createElement('div');
    const name = document.createElement('strong');
    const tags = document.createElement('small');
    const isSelf = player.id === session.player_id;
    name.textContent = (player.id === state.host_player_id ? '👑 ' : '') + player.nickname;
    const parts = [player.online ? 'Online' : 'Offline'];
    if (player.id === state.host_player_id) parts.push('Host');
    if (isSelf) parts.push('You');
    if (player.participation === 'player') parts.push(player.ready ? 'Ready' : 'Not ready');
    else parts.push(player.participation === 'spectator' ? 'Spectator' : 'Eliminated');
    tags.textContent = parts.join(' · ');
    details.append(name, tags);
    row.append(details);
    if (host && !isSelf) {
      const remove = document.createElement('button');
      remove.className = 'remove-player';
      remove.type = 'button';
      remove.textContent = 'Remove';
      remove.setAttribute('aria-label', 'Remove ' + player.nickname);
      remove.addEventListener('click', async () => {
        if (await confirmRoomAction('Remove ' + player.nickname + ' from this room?', 'Remove') && active === session) {
          void perform('triplay_remove_player', { p_target: player.id });
        }
      });
      row.append(remove);
    }
    return row;
  }

  function render(session) {
    if (active !== session) return;
    const state = session.state;
    roomInvites.setCode(state?.code || session.code);
    const players = state?.players || [];
    const self = players.find((player) => player.id === session.player_id);
    const host = Boolean(self && state.host_player_id === self.id);
    const blocked = session.reconnecting || session.busy || !self?.online;
    const game = games[(state?.selected_game || 0) - 1];
    const participants = players.filter((player) => player.participation === 'player');
    const allReady = participants.every((player) => player.ready && player.online);
    const enough = Boolean(game && participants.length >= game.min && participants.length <= 10);
    history.reconcile(session);
    renderConnection(session.reconnecting);
    byId('lobby-history').disabled = !self || session.reconnecting;
    byId('spectator-history').hidden = !self || self.participation === 'player';
    if (isSupportedGame(state?.game?.number)) {
      if (byId('dice-game').hidden) {
        showNotice(byId('dice-status'), '');
        showScreen('dice-game');
      }
      renderHelp('game-help', state.game.number);
      gameScreen.render(state.game, state.code, {
        blocked, reconnecting: session.reconnecting, realtimeInterrupted: session.realtimeInterrupted,
        participant: self?.participation === 'player', playerId: session.player_id, host
      });
      return;
    }
    const telepathyResult = state?.telepathy_results;
    if (telepathyResult && session.dismissedTelepathy !== telepathyResult.id
      && preferences.read('telepathy-result.' + session.room_id) !== telepathyResult.id) {
      gameScreen.close();
      if (byId('telepathy-results').hidden) {
        showTelepathyResults(telepathyResult);
        showScreen('telepathy-results');
      }
      return;
    }
    if (!byId('telepathy-results').hidden) showScreen('lobby');
    const mostLikelyResult = state?.most_likely_results;
    if (mostLikelyResult && preferences.read('most-likely-result.' + session.room_id) !== mostLikelyResult.id
      && session.dismissedMostLikely !== mostLikelyResult.id) {
      gameScreen.close();
      if (mostLikelyResults.hidden) {
        renderMostLikelyResults(mostLikelyResult);
        showScreen('most-likely-results');
      }
      return;
    }
    if (!mostLikelyResults.hidden) showScreen('lobby');
    const wavelengthResult = state?.wavelength_results;
    if (wavelengthResult && preferences.read('wavelength-result.' + session.room_id) !== wavelengthResult.id
      && session.dismissedWavelength !== wavelengthResult.id) {
      gameScreen.close();
      if (wavelengthResults.hidden) {
        renderWavelengthResults(wavelengthResult);
        showScreen('wavelength-results');
      }
      return;
    }
    if (!wavelengthResults.hidden) showScreen('lobby');
    const undercoverResult = state?.undercover_results;
    if (undercoverResult && preferences.read('undercover-result.' + session.room_id) !== undercoverResult.id
      && session.dismissedUndercover !== undercoverResult.id) {
      gameScreen.close();
      if (undercoverResults.hidden) {
        renderUndercoverResults(undercoverResult);
        showScreen('undercover-results');
      }
      return;
    }
    if (!undercoverResults.hidden) showScreen('lobby');
    const results = state?.forbidden_results;
    if (results && preferences.read('forbidden-result.' + session.room_id) !== results.id
      && session.dismissedResult !== results.id) {
      gameScreen.close();
      if (resultsScreen.hidden) {
        renderResults(results);
        showScreen('forbidden-results');
      }
      return;
    }
    if (!resultsScreen.hidden) showScreen('lobby');
    if (!byId('dice-game').hidden) {
      gameScreen.close();
      showScreen('lobby');
      setLobbyNotice('The game ended. You’re back in the room lobby.');
    }
    byId('lobby-connection').hidden = !session.realtimeInterrupted || session.reconnecting;
    byId('lobby-code').value = state?.code || session.code || '';
    byId('copy-code').disabled = !state || session.reconnecting;
    const count = players.length + ' / 10';
    if (byId('player-count').textContent !== count) byId('player-count').textContent = count;
    const rosterKey = JSON.stringify([players, state?.host_player_id]);
    if (session.rosterKey !== rosterKey) {
      session.rosterKey = rosterKey;
      roster.replaceChildren(...players.map((player) => createMemberRow(player, state, session, host)));
    }
    for (const button of roster.querySelectorAll('button')) button.disabled = blocked;
    readyButton.disabled = blocked || self?.participation !== 'player';
    readyButton.hidden = Boolean(self && self.participation !== 'player');
    readyButton.textContent = self?.ready ? 'Unready' : 'Ready';
    readyButton.setAttribute('aria-pressed', String(Boolean(self?.ready)));

    for (const [index, button] of gameButtons.entries()) {
      button.disabled = blocked || !host;
      button.setAttribute('aria-pressed', String(state?.selected_game === index + 1));
    }
    roundsSelect.disabled = blocked || !host;
    byId('planned-rounds-setting').hidden = [6, 7, 8].includes(state?.selected_game);
    const mode = byId('telepathy-mode');
    byId('telepathy-mode-setting').hidden = state?.selected_game !== 8;
    mode.disabled = blocked || !host || !state?.telepathy_mode;
    mode.value = state?.telepathy_mode || 'category';
    byId('telepathy-mode-description').textContent = mode.value === 'freedom'
      ? 'Start with any word, then connect the latest answers. Matching players win.'
      : 'Receive a category and earn points for matching answers in unlimited rounds.';
    byId('forbidden-difficulty-setting').hidden = state?.selected_game !== 2;
    difficultySelect.disabled = blocked || !host || !state?.forbidden_difficulty;
    difficultySelect.value = state?.forbidden_difficulty || 'mixed';
    byId('undercover-category-setting').hidden = state?.selected_game !== 1;
    categorySelect.disabled = blocked || !host || !state?.undercover_category;
    categorySelect.value = state?.undercover_category || 'random';
    byId('most-likely-category-setting').hidden = state?.selected_game !== 7;
    mostLikelyCategory.disabled = blocked || !host || !state?.most_likely_category;
    mostLikelyCategory.value = state?.most_likely_category || 'mixed';
    if (state) roundsSelect.value = String(state.planned_rounds);
    startButton.hidden = !host;
    startButton.disabled = blocked || !host || !enough || !allReady;
    const hint = !game ? 'Choose a game to see its player requirement.'
      : !enough ? game.name + ' needs at least ' + game.min + ' participating players.'
      : !allReady ? 'Waiting for every participating player to be online and ready.'
      : 'Everyone is ready.';
    renderHelp('lobby-help', state?.selected_game);
    byId('start-hint').textContent = session.starting ? 'Starting game…'
      : host ? hint : game ? 'The host starts the game when everyone is ready.' : 'Waiting for the host to choose a game.';
    leaveButton.disabled = session.reconnecting || session.busy || !self;
  }

  function setReconnecting(session, value) {
    if (active !== session) return;
    session.reconnecting = value;
    render(session);
  }

  function sync(session, withHeartbeat = false, supersede = false) {
    if (active !== session) return;
    if (supersede) session.snapshotVersion += 1;
    session.queued = true;
    session.heartbeatQueued ||= withHeartbeat;
    if (!session.syncing) {
      session.syncing = Promise.resolve().then(async () => {
        try {
          while (active === session && session.queued) {
            const heartbeat = session.heartbeatQueued;
            session.queued = session.heartbeatQueued = false;
            await refreshRoom(session, heartbeat);
          }
        } finally {
          session.syncing = null;
        }
      });
    }
    return session.syncing;
  }

  async function refreshRoom(session, withHeartbeat) {
    const version = session.snapshotVersion;
    const args = { p_room: session.room_id, p_player: session.player_id };
    try {
      if (!navigator.onLine) throw new Error('Offline');
      if (withHeartbeat || session.reconnecting) {
        const heartbeat = await rpc(session.client, 'triplay_lobby_resume', args);
        if (active !== session || handleExit(session, heartbeat.status)) return;
        if (heartbeat.status !== 'ok') throw new Error('Could not restore room');
      }
      const snapshot = await rpc(session.client, 'triplay_lobby_snapshot', args);
      if (active !== session || version !== session.snapshotVersion) return;
      if (handleExit(session, snapshot.status)) return;
      if (snapshot.status !== 'ok') throw new Error('Could not refresh room');
      session.state = snapshot;
      setReconnecting(session, false);
    } catch (error) {
      if (active !== session) return;
      if (error.code === 'PGRST202' || error.code === '42501') {
        stop(session, errorMessage(error), true);
      } else {
        setReconnecting(session, true);
      }
    }
  }

  function connect(client, membership) {
    const session = {
      ...membership, client, reconnecting: true, snapshotVersion: 0
    };
    active = session;
    preferences.write('room', JSON.stringify(membership));
    setLobbyNotice('');
    showScreen('lobby');
    render(session);
    session.timer = setInterval(() => void sync(session, true), heartbeatMs);
    void sync(session, true);

    session.channel = client.channel('triplay-lobby-' + session.room_id)
      .on('postgres_changes', {
        event: 'UPDATE', schema: 'public', table: 'triplay_lobby_updates',
        filter: 'room_id=eq.' + session.room_id
      }, () => {
        if (active !== session || session.refreshTimer) return;
        session.refreshTimer = setTimeout(() => {
          session.refreshTimer = null;
          void sync(session);
        }, 80);
      })
      .subscribe((status) => {
        if (active !== session) return;
        const recovering = session.realtimeInterrupted === true && status === 'SUBSCRIBED';
        session.realtimeInterrupted = status !== 'SUBSCRIBED';
        render(session);
        if (status === 'SUBSCRIBED' || status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          void sync(session, recovering);
        }
      });
  }

  async function enter(name, args, notice) {
    if (entering || active) return;
    setEntering(true);
    showNotice(notice, name === 'triplay_create_room' ? 'Creating room…' : 'Joining room…');
    try {
      const client = await authForRoom();
      await rpc(client, 'triplay_lobby_snapshot', { p_room: null, p_player: null });
      const result = await rpc(client, name, args);
      if (result.status !== 'ok') {
        showNotice(notice, messages[result.status] || 'Could not enter the room.', true);
        return;
      }
      showNotice(notice, '');
      if (name === 'triplay_join_room') roomInvites.acceptIncoming(args.p_nickname);
      connect(client, { room_id: result.room_id, player_id: result.player_id, code: result.code });
    } catch (error) {
      showNotice(notice, errorMessage(error), true);
    } finally {
      setEntering(false);
    }
  }

  async function perform(name, args = {}) {
    const session = active;
    if (!session?.state || session.busy || session.reconnecting) return;
    session.busy = true;
    session.starting = name === 'triplay_start_game';
    const pendingMessage = name === 'triplay_vote_game' || args.p_action === 'vote'
      ? 'Submitting vote…' : args.p_action === 'guess'
        ? 'Submitting guess…' : '';
    setLobbyNotice('');
    showNotice(gameActionStatus, pendingMessage);
    render(session);
    try {
      const result = await rpc(session.client, name, { p_room: session.room_id, ...args });
      if (active !== session) return;
      if (name === 'triplay_leave_room' && result.status === 'ok') {
        stop(session, 'You left the room.');
        return;
      }
      if (result.status !== 'ok') {
        setLobbyNotice(messages[result.status] || 'That action could not be completed.', true);
      }
      await sync(session, result.status === 'room_unavailable', true);
    } catch (error) {
      if (active === session) {
        setLobbyNotice(errorMessage(error, name), true);
        if (!error.code || !navigator.onLine) setReconnecting(session, true);
        void sync(session, true, true);
      }
    } finally {
      session.busy = session.starting = false;
      showNotice(gameActionStatus, '');
      render(session);
    }
  }

  function changeSettings(game, rounds) {
    void perform('triplay_configure_lobby', { p_game: game, p_rounds: rounds });
  }

  createButton.addEventListener('click', () => {
    if (checkNickname()) {
      void enter('triplay_create_room', { p_nickname: nickname.value.trim() }, homeStatus);
    }
  });
  joinForm.addEventListener('submit', (event) => {
    event.preventDefault();
    const confirmedNickname = roomInvites.nicknameForJoin();
    if (!confirmedNickname) return;
    if (!/^[1-9][0-9]{3}$/.test(codeInput.value)) {
      codeInput.setAttribute('aria-invalid', 'true');
      showNotice(codeStatus, messages.invalid_code, true);
      codeInput.focus();
      return;
    }
    void enter('triplay_join_room', {
      p_code: Number(codeInput.value), p_nickname: confirmedNickname
    }, codeStatus);
  });
  roundsSelect.addEventListener('change', () => {
    if (active?.state) changeSettings(active.state.selected_game, Number(roundsSelect.value));
  });
  categorySelect.addEventListener('change', () => {
    void perform('triplay_set_undercover_category', { p_category: categorySelect.value });
  });
  mostLikelyCategory.addEventListener('change', () => {
    void perform('triplay_set_most_likely_category', { p_category: mostLikelyCategory.value });
  });
  byId('telepathy-mode').addEventListener('change', (event) => {
    void perform('triplay_set_telepathy_mode', { p_mode: event.currentTarget.value });
  });
  byId('telepathy-back').addEventListener('click', () => {
    const result = active?.state?.telepathy_results;
    if (!result) return;
    active.dismissedTelepathy = result.id;
    preferences.write('telepathy-result.' + active.room_id, result.id);
    render(active);
  });
  byId('most-likely-back').addEventListener('click', () => {
    const result = active?.state?.most_likely_results;
    if (!result) return;
    active.dismissedMostLikely = result.id;
    preferences.write('most-likely-result.' + active.room_id, result.id);
    render(active);
  });
  byId('wavelength-back').addEventListener('click', () => {
    const result = active?.state?.wavelength_results;
    if (!result) return;
    active.dismissedWavelength = result.id;
    preferences.write('wavelength-result.' + active.room_id, result.id);
    render(active);
  });
  byId('undercover-back').addEventListener('click', () => {
    const result = active?.state?.undercover_results;
    if (!result) return;
    active.dismissedUndercover = result.id;
    preferences.write('undercover-result.' + active.room_id, result.id);
    render(active);
  });
  difficultySelect.addEventListener('change', () => {
    void perform('triplay_set_forbidden_difficulty', { p_difficulty: difficultySelect.value });
  });
  byId('forbidden-back').addEventListener('click', () => {
    const result = active?.state?.forbidden_results;
    if (!result) return;
    active.dismissedResult = result.id;
    preferences.write('forbidden-result.' + active.room_id, result.id);
    render(active);
  });
  readyButton.addEventListener('click', () => {
    if (active?.state?.selected_game === 7) countdownWarning.unlock();
    void perform('triplay_set_ready', { p_ready: readyButton.getAttribute('aria-pressed') !== 'true' });
  });
  startButton.addEventListener('click', () => {
    const state = active?.state;
    if (state) void perform('triplay_start_game', {
      p_game: state.selected_game, p_rounds: state.planned_rounds
    });
  });
  leaveButton.addEventListener('click', async () => {
    const session = active;
    if (await confirmRoomAction('Leave this room?', 'Leave') && active === session) void perform('triplay_leave_room');
  });
  byId('copy-code').addEventListener('click', async () => {
    const field = byId('lobby-code');
    const session = active;
    try {
      await navigator.clipboard.writeText(field.value);
      if (active === session) setLobbyNotice('Room code copied.');
    } catch {
      if (active !== session) return;
      field.select();
      field.setSelectionRange(0, field.value.length);
      setLobbyNotice('The room code is selected. Use your device’s Copy command.');
    }
  });

  window.addEventListener('offline', () => {
    if (active) setReconnecting(active, true);
  });
  window.addEventListener('online', () => {
    if (active) void sync(active, true);
    else restoreSavedMembership();
  });
  window.addEventListener('pageshow', (event) => {
    if (event.persisted && active) void sync(active, true);
  });
  let hiddenAt;
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      hiddenAt = Date.now();
    } else if (active) {
      if (hiddenAt && Date.now() - hiddenAt > 3000) setReconnecting(active, true);
      void sync(active, true);
      hiddenAt = null;
    }
  });

  function restoreSavedMembership() {
    if (active || entering) return;
    const saved = readMembership();
    if (!saved) return;
    roomInvites.clearIncoming();
    setEntering(true);
    showNotice(homeStatus, 'Restoring your room…');
    authForRoom().then((client) => {
      showNotice(homeStatus, '');
      connect(client, saved);
    }).catch((error) => showNotice(homeStatus, errorMessage(error), true))
      .finally(() => setEntering(false));
  }

  if (readMembership()) restoreSavedMembership();
  else roomInvites.openIncoming();
})();

