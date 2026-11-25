const mostLikelyVotes = (count) => count + (count === 1 ? ' vote' : ' votes');

function mostLikelyWinners(rows, scoreField) {
  const highest = Math.max(0, ...rows.map((row) => row[scoreField]));
  const names = highest ? rows.filter((row) => row[scoreField] === highest).map((row) => row.nickname) : [];
  return {
    highest,
    text: names.length ? (names.length > 1 ? 'Joint winners: ' : 'Most votes: ') + names.join(', ')
      : 'No votes received'
  };
}

function createMostLikelyResults() {
  const get = (id) => document.getElementById(id);
  let shown;

  return (result) => {
    if (shown === result.id) return;
    shown = result.id;
    const winners = mostLikelyWinners(result.standings, 'score');
    get('most-likely-final-winners').textContent = winners.text;
    const rows = gameStandingRows(result.standings, mostLikelyVotes);
    rows.forEach((row, index) => {
      row.dataset.winner = String(winners.highest > 0 && result.standings[index].rank === 1);
    });
    get('most-likely-final-standings').replaceChildren(...rows);
    if (winners.highest) celebrateResult(get('most-likely-confetti'));
  };
}

function createMostLikelyScreen({ act, refresh }) {
  const get = (id) => document.getElementById(id);
  const choices = get('most-likely-choices');
  const confirm = get('most-likely-confirm');
  const clock = get('most-likely-clock');
  const skip = createVotingSkip({
    button: get('most-likely-skip'),
    panel: get('most-likely-skip-panel'),
    cancel: get('most-likely-skip-cancel'),
    start: get('most-likely-skip-confirm'),
    onStart: () => submit('skip')
  });
  let data;
  let selected;
  let roundKey;
  let choicesKey;
  let resultsKey;
  let remaining = 0;
  let canAct = false;
  let sample;
  let timer;
  const warn = countdownWarning.createPhaseWarning();
  let lastRefresh = -Infinity;

  function setText(element, text) {
    if (element.textContent !== text) element.textContent = text;
  }

  function submit(action, target = null) {
    if (!data) return;
    countdownWarning.unlock();
    void act('triplay_most_likely_action', { p_turn: data.turn, p_action: action, p_target: target });
  }

  function updateSelection() {
    setText(get('most-likely-picked'), selected ? 'Vote for ' + selected.nickname + '? Your vote is final.'
      : 'Choose one other player.');
    for (const button of choices.children) {
      button.disabled = !canAct || remaining === 0;
      button.setAttribute('aria-pressed', String(button.dataset.player === selected?.id));
    }
    confirm.disabled = !canAct || !selected || remaining === 0;
  }

  confirm.addEventListener('click', () => {
    if (selected && !confirm.disabled) submit('vote', selected.id);
  });
  get('most-likely-next').addEventListener('click', () => submit('next'));

  function showTally(results, standings) {
    const winners = mostLikelyWinners(results, 'votes');
    const total = results.reduce((sum, player) => sum + player.votes, 0);
    setText(get('most-likely-question-winners'), winners.text);
    get('most-likely-bars').replaceChildren(...results.map((player) => {
      const item = document.createElement('li');
      const name = document.createElement('strong');
      const count = document.createElement('span');
      const row = document.createElement('div');
      const track = document.createElement('div');
      const bar = document.createElement('span');
      item.dataset.winner = String(winners.highest > 0 && player.votes === winners.highest);
      row.className = 'wavelength-score-row';
      name.textContent = player.nickname;
      count.textContent = mostLikelyVotes(player.votes);
      track.className = 'most-likely-track';
      track.setAttribute('aria-hidden', 'true');
      bar.className = 'most-likely-bar';
      bar.style.width = (total ? 100 * player.votes / total : 0) + '%';
      row.append(name, count);
      track.append(bar);
      item.append(row, track);
      return item;
    }));
    get('most-likely-standings').replaceChildren(...gameStandingRows(standings, mostLikelyVotes));
  }

  function close() {
    clearInterval(timer);
    skip.close();
    data = selected = roundKey = choicesKey = resultsKey = sample = undefined;
    remaining = 0;
    lastRefresh = -Infinity;
    canAct = false;
  }

  function render(game, { blocked, reconnecting, host }) {
    const panel = get('most-likely-play');
    panel.hidden = game.number !== 7 || !game.most_likely;
    if (panel.hidden) return;

    data = game.most_likely;
    const key = [game.id, game.generation, data.turn].join(':');
    if (key !== roundKey) {
      roundKey = key;
      remaining = -1;
      selected = undefined;
      get('most-likely-ranking-details').open = false;
    }
    const voting = data.phase === 'most_likely_voting';
    canAct = voting && data.can_vote && !blocked;
    setText(get('most-likely-phase'), 'Question ' + data.turn + (voting ? ' · Voting' : ' · Results'));
    setText(get('most-likely-question'), data.prompt);
    const progress = data.submitted + ' of ' + data.eligible + ' votes locked.';
    setText(get('most-likely-progress'), voting
      ? !data.seated ? 'You’ll join the next question.'
        : progress + (data.voted ? ' Your vote is locked.' : '')
      : data.seated && !host ? 'Waiting for the host to continue.' : '');

    const newChoicesKey = voting && data.can_vote ? JSON.stringify(data.targets) : '';
    choices.hidden = !newChoicesKey;
    get('most-likely-vote-controls').hidden = choices.hidden;
    if (choicesKey !== newChoicesKey) {
      choicesKey = newChoicesKey;
      if (selected && !data.targets.some((p) => p.id === selected.id)) selected = undefined;
      choices.replaceChildren(...(newChoicesKey ? data.targets.map((player) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = player.nickname;
        button.dataset.player = player.id;
        button.addEventListener('click', () => {
          countdownWarning.unlock();
          selected = player;
          updateSelection();
        });
        return button;
      }) : []));
    }

    get('most-likely-question-results').hidden = voting;
    if (!voting && resultsKey !== key) {
      resultsKey = key;
      showTally(data.results, data.standings);
    }
    const next = get('most-likely-next');
    next.hidden = voting || !host;
    next.disabled = blocked || game.request?.status === 'pending';

    clearInterval(timer);
    clock.hidden = !voting;
    if (!voting) {
      skip.render(false, blocked, key);
      return;
    }
    if (sample?.key !== key || sample.serverTime !== game.server_time) {
      sample = { key, serverTime: game.server_time,
        deadline: performance.now() + Date.parse(data.deadline) - Date.parse(game.server_time) };
    }

    function tick() {
      const now = performance.now();
      const seconds = Math.max(0, Math.ceil((sample.deadline - now) / 1000));
      if (seconds !== remaining) {
        remaining = seconds;
        setText(clock, '0:' + String(seconds).padStart(2, '0'));
        clock.dataset.warning = String(seconds <= 10);
        updateSelection();
      }
      skip.render(host && seconds > 0, blocked, key);
      if (!reconnecting && seconds <= 10) warn(key, seconds);
      if (!seconds && !reconnecting && now - lastRefresh > 1500) {
        lastRefresh = now;
        queueMicrotask(refresh);
      }
    }
    tick();
    updateSelection();
    timer = setInterval(tick, 200);
  }

  return { render, close };
}

