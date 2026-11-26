function createTelepathyScreen({ act, refresh }) {
  const get = (id) => document.getElementById(id);
  const panel = get('telepathy-play');
  const form = get('telepathy-form');
  const input = get('telepathy-answer');
  const next = get('telepathy-next');
  const clock = get('telepathy-clock');
  const warn = countdownWarning.createPhaseWarning();
  let current;
  let shown;
  let sample;
  let timer;
  let lastRefresh = -Infinity;

  function text(el, value) {
    if (el.textContent !== value) el.textContent = value;
  }

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    if (!current || input.disabled) return;
    countdownWarning.unlock();
    void act('triplay_telepathy_action', { p_turn: current.turn, p_action: 'answer', p_answer: input.value });
  });

  next.addEventListener('click', () => {
    if (!current || next.disabled) return;
    void act('triplay_telepathy_action', { p_turn: current.turn, p_action: 'next', p_answer: null });
  });

  for (const [id, action] of [['telepathy-play-again', 'play_again'], ['telepathy-match-back', 'lobby']]) {
    get(id).addEventListener('click', () => {
      if (!current || get(id).disabled) return;
      void act('triplay_telepathy_action', { p_turn: current.turn, p_action: action, p_answer: null });
    });
  }

  function close() {
    clearInterval(timer);
    current = shown = sample = undefined;
    input.value = '';
  }

  function render(game, { blocked, reconnecting, host }) {
    clearInterval(timer);
    const data = game.telepathy;
    panel.hidden = game.number !== 8 || !data;
    if (panel.hidden) return;
    const key = [game.id, game.generation, data.turn, data.phase].join(':');
    const answering = data.phase === 'telepathy_answer';
    const freedom = data.mode === 'freedom';
    const matched = data.phase === 'telepathy_matched';
    const intermission = data.phase === 'telepathy_intermission';
    const previous = get('telepathy-previous');
    previous.hidden = !answering || !data.previous?.length;
    get('telepathy-match').hidden = !matched;
    get('telepathy-wait-host').hidden = host;
    for (const id of ['telepathy-play-again', 'telepathy-match-back']) {
      get(id).hidden = !host;
      get(id).disabled = blocked;
    }
    if (key !== shown) {
      input.value = '';
      shown = key;
      if (!answering) renderRound(data);
      if (!previous.hidden) previous.replaceChildren(...data.previous.map(answerRow));
      if (matched) showMatch(data.freedom_result);
    }
    current = data;
    text(get('telepathy-round'), (freedom ? 'Freedom' : 'Category') + ' · Round ' + data.turn);
    text(get('telepathy-prompt'), data.prompt);
    text(get('telepathy-progress'), answering
      ? data.submitted + ' of ' + data.eligible + ' answers submitted. ' +
        (data.locked ? 'Your answer is locked.' : data.seated ? '' : 'You’ll join the next round.')
      : intermission ? 'No match yet!' : 'Round results');
    form.hidden = !answering || data.locked || !data.seated;
    get('telepathy-round-results').hidden = answering;
    next.hidden = answering || freedom || !host;
    next.disabled = blocked || game.request?.status === 'pending';
    clock.hidden = !answering && !intermission;
    if (!answering && !intermission) return;
    if (sample?.key !== key || sample.server !== game.server_time) {
      sample = { key, server: game.server_time,
        end: performance.now() + Date.parse(data.deadline) - Date.parse(game.server_time) };
    }
    function tick() {
      const now = performance.now();
      const seconds = Math.max(0, Math.ceil((sample.end - now) / 1000));
      text(clock, '0:' + String(seconds).padStart(2, '0'));
      clock.dataset.warning = String(seconds <= 10);
      input.disabled = get('telepathy-submit').disabled = blocked || seconds === 0;
      if (answering && !reconnecting && seconds <= 10) warn(key, seconds);
      if (!reconnecting && seconds === 0 && now - lastRefresh > 1700) {
        lastRefresh = now;
        queueMicrotask(refresh);
      }
    }
    tick();
    timer = setInterval(tick, 200);
  }

  function answerRow(item) {
    const row = document.createElement('li');
    const label = document.createElement('strong');
    label.textContent = item.nickname + ' · ' + (item.answer ?? 'No answer');
    row.append(label);
    return row;
  }

  function showMatch(result) {
    text(get('telepathy-match-rounds'), result.rounds + (result.rounds === 1 ? ' round taken' : ' rounds taken'));
    const groups = new Map();
    for (const winner of result.winners) {
      if (!groups.has(winner.group)) groups.set(winner.group, { names: [], words: new Set() });
      const group = groups.get(winner.group);
      group.names.push(winner.nickname);
      group.words.add(winner.answer);
    }
    get('telepathy-winning-groups').replaceChildren(...Array.from(groups.values(), group => {
      const row = document.createElement('li');
      row.textContent = group.names.join(', ') + ' matched ' + [...group.words].join(' / ');
      return row;
    }));
    celebrateResult(get('telepathy-match-confetti'));
    get('telepathy-match-title').focus();
  }

  function renderRound(data) {
    const groups = new Map();
    const rows = data.results.map((item) => {
      const startsGroup = Boolean(item.group && !groups.has(item.group));
      if (startsGroup) groups.set(item.group, groups.size + 1);
      const row = document.createElement('li');
      const header = document.createElement('strong');
      const detail = document.createElement('small');
      header.textContent = item.nickname + ' · ' + (item.answer ?? 'No answer');
      detail.textContent = data.mode === 'freedom' ? (startsGroup || item.group ? 'Match group ' + groups.get(item.group) : '') : item.points ? 'Match group ' + groups.get(item.group) + ' · +1 point' : '0 points';
      if (item.group) row.dataset.match = String(groups.get(item.group));
      if (startsGroup) row.dataset.matchStart = 'true';
      row.append(header);
      if (detail.textContent) row.append(detail);
      return row;
    });
    const answers = get('telepathy-answers');
    answers.setAttribute('aria-label', data.mode === 'freedom' ? 'Round answers' : 'Answers and round points');
    answers.replaceChildren(...rows);
    get('telepathy-round-standings').hidden = data.mode === 'freedom';
    get('telepathy-standings').replaceChildren(...gameStandingRows(data.standings || []));
  }

  return { render, close };
}

function showTelepathyResults(result) {
  document.getElementById('telepathy-final-standings').hidden = result.mode === 'freedom';
  const winners = (result.standings || []).filter(row => row.rank === 1 && row.score > 0);
  document.getElementById('telepathy-winners').textContent = winners.length
    ? (winners.length > 1 ? 'Joint winners: ' : 'Winner: ') + winners.map(row => row.nickname).join(', ')
    : result.mode === 'freedom' ? 'No winner. The game ended without a match.' : 'No winner. Everyone finished with zero points.';
  document.getElementById('telepathy-final-standings').replaceChildren(...gameStandingRows(result.standings || []));
  if (winners.length) celebrateResult(document.getElementById('telepathy-confetti'));
}
