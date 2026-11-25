function gameStandingRows(standings, formatScore = (value) => value + ' pts') {
  return standings.map((player) => {
    const item = document.createElement('li');
    const row = document.createElement('div');
    const name = document.createElement('strong');
    const score = document.createElement('span');
    row.className = 'wavelength-score-row';
    name.textContent = '#' + player.rank + ' · ' + player.nickname;
    score.textContent = formatScore(player.score);
    row.append(name, score);
    item.append(row);
    return item;
  });
}

function createWavelengthResults() {
  const get = (id) => document.getElementById(id);
  let shown;

  return (result) => {
    if (shown === result.id) return;
    shown = result.id;
    const winners = result.standings.filter((player) => player.rank === 1).map((player) => player.nickname);
    get('wavelength-winners').textContent = winners.length
      ? (winners.length > 1 ? 'Joint winners: ' : 'Winner: ') + winners.join(', ') : 'No scores were recorded.';
    get('wavelength-final-standings').replaceChildren(...gameStandingRows(result.standings));
    if (winners.length) celebrateResult(get('wavelength-confetti'));
  };
}

function createWavelengthDial(canvas, onChange) {
  const ctx = canvas.getContext('2d');
  const center = { x: 320, y: 310 };
  const radius = 267;
  let view;
  let paintedState;

  function point(value, distance) {
    const angle = Math.PI * (1 - (value - 1) / 99);
    return { x: center.x + Math.cos(angle) * distance, y: center.y - Math.sin(angle) * distance };
  }

  function paint() {
    if (!ctx || !view) return;
    const colors = getComputedStyle(canvas);
    const color = (name) => colors.getPropertyValue(name).trim();
    function line(from, to, shade, width) {
      ctx.beginPath();
      ctx.strokeStyle = shade;
      ctx.lineWidth = width;
      ctx.moveTo(from.x, from.y);
      ctx.lineTo(to.x, to.y);
      ctx.stroke();
    }

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(center.x, center.y, radius, Math.PI, 2 * Math.PI);
    ctx.lineWidth = 30;
    ctx.strokeStyle = color('--tint');
    ctx.stroke();
    for (let index = 0; index <= 20; index++) {
      const tick = 1 + index * 99 / 20;
      const major = index % 5 === 0;
      line(point(tick, radius - (major ? 13 : 7)), point(tick, radius + 11),
        color(major ? '--accent' : '--muted'), major ? 3 : 2);
    }
    line({ x: center.x - radius, y: center.y }, { x: center.x + radius, y: center.y }, color('--line'), 2);
    if (Number.isInteger(view.target)) {
      line(center, point(view.target, radius - 22), color('--accent'), 8);
      const dot = point(view.target, radius);
      ctx.beginPath();
      ctx.arc(dot.x, dot.y, 11, 0, 2 * Math.PI);
      ctx.fillStyle = color('--accent');
      ctx.fill();
    }
    if (Number.isInteger(view.pointer)) line(center, point(view.pointer, radius - 22), color('--text'), 8);
    for (const [index, guess] of view.guesses.entries()) {
      const distance = radius - 36 - (index % 3) * 15;
      const dot = point(guess, distance);
      ctx.beginPath();
      ctx.arc(dot.x, dot.y, 6, 0, 2 * Math.PI);
      ctx.fillStyle = color('--text');
      ctx.fill();
    }
    ctx.beginPath();
    ctx.arc(center.x, center.y, 10, 0, 2 * Math.PI);
    ctx.fillStyle = color('--text');
    ctx.fill();
  }

  function position(event) {
    const rect = canvas.getBoundingClientRect();
    const x = (event.clientX - rect.left) * canvas.width / rect.width - center.x;
    const y = center.y - (event.clientY - rect.top) * canvas.height / rect.height;
    const angle = Math.atan2(Math.max(0, y), x);
    onChange(Math.round(1 + (1 - angle / Math.PI) * 99));
  }

  canvas.addEventListener('pointerdown', (event) => {
    if (!view?.adjustable || !event.isPrimary || event.button !== 0) return;
    canvas.setPointerCapture?.(event.pointerId);
    position(event);
  });
  canvas.addEventListener('pointermove', (event) => {
    if (view?.adjustable && event.isPrimary && (canvas.hasPointerCapture?.(event.pointerId) ?? event.buttons === 1)) position(event);
  });
  new MutationObserver(paint).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

  return {
    render(state) {
      const key = JSON.stringify(state);
      if (key === paintedState) return;
      paintedState = key;
      view = state;
      canvas.classList.toggle('is-adjustable', state.adjustable);
      let description = 'Semicircular spectrum, 1 to 100.';
      if (Number.isInteger(state.target)) description += ' Target ' + state.target + '.';
      if (Number.isInteger(state.pointer)) description += ' Your guess ' + state.pointer + '.';
      if (state.guesses.length) description += ' Submitted guesses ' + state.guesses.join(', ') + '.';
      canvas.setAttribute('aria-label', description);
      paint();
    },
    close() {
      view = null;
      paintedState = null;
      canvas.classList.remove('is-adjustable');
      if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
      canvas.setAttribute('aria-label', 'Spectrum from 1 to 100');
    }
  };
}

function createWavelengthScreen(act) {
  const get = (id) => document.getElementById(id);
  const panel = get('wavelength-play');
  const input = get('wavelength-slider');
  const clueInput = get('wavelength-typed');
  const confirm = get('wavelength-confirm');
  const review = get('wavelength-review');
  const lock = get('wavelength-lock');
  const dial = createWavelengthDial(get('wavelength-dial'), select);
  let data;
  let roundKey;
  let resultKey;
  let selected = 50;
  let reviewed;
  let adjustable = false;

  function write(element, value) {
    if (element.textContent !== value) element.textContent = value;
  }

  function send(action, clue = null, guess = null) {
    if (data) void act('triplay_wavelength_action', {
      p_turn: data.round, p_action: action, p_clue: clue, p_guess: guess
    });
  }

  function select(value) {
    if (!adjustable || reviewed !== undefined) return;
    selected = value;
    input.value = String(value);
    write(get('wavelength-value'), String(value));
    dial.render({ pointer: value, target: null, guesses: [], adjustable: true });
  }

  function cancelReview(restoreFocus = false) {
    reviewed = undefined;
    confirm.hidden = true;
    input.disabled = !adjustable;
    review.disabled = !adjustable;
    if (restoreFocus && !review.disabled) review.focus();
  }

  get('wavelength-clue-form').addEventListener('submit', (event) => {
    event.preventDefault();
    send('typed', clueInput.value);
  });
  get('wavelength-verbal').addEventListener('click', () => send('verbal'));
  input.addEventListener('input', () => select(Number(input.value)));
  review.addEventListener('click', () => {
    if (!adjustable) return;
    reviewed = selected;
    write(get('wavelength-confirm-text'), 'Lock in ' + reviewed + '?');
    input.disabled = review.disabled = true;
    lock.disabled = false;
    confirm.hidden = false;
    get('wavelength-cancel').focus();
  });
  get('wavelength-cancel').addEventListener('click', () => cancelReview(true));
  confirm.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      cancelReview(true);
    }
  });
  lock.addEventListener('click', () => {
    if (!adjustable || reviewed === undefined) return;
    const guess = reviewed;
    cancelReview(true);
    send('guess', null, guess);
  });
  get('wavelength-next').addEventListener('click', () => send('next'));

  function close() {
    data = roundKey = resultKey = undefined;
    adjustable = false;
    cancelReview();
    dial.close();
  }

  function render(game, { blocked, host }) {
    panel.hidden = game.number !== 6;
    if (panel.hidden || !game.wavelength) return;
    data = game.wavelength;
    const key = [game.id, game.generation, data.round].join(':');
    const cluePhase = data.phase === 'wavelength_clue';
    const guessing = data.phase === 'wavelength_guess';
    const results = data.phase === 'wavelength_results';
    const canGuess = guessing && data.is_seated && !data.is_clue_giver && data.own_guess === null;

    adjustable = canGuess && !blocked;
    if (key !== roundKey) {
      roundKey = key;
      clueInput.value = '';
      selected = 50;
      cancelReview();
    }
    if (!canGuess) cancelReview();

    write(get('wavelength-phase'), 'Round ' + data.round + ' · ' + (cluePhase ? 'Clue' : guessing ? 'Guessing' : 'Results'));
    const message = results ? data.clue_giver + ' gave the clue.'
      : !data.is_seated ? 'You’ll join the next round.'
        : cluePhase ? data.is_clue_giver ? 'Give a clue for the target.' : 'Waiting for ' + data.clue_giver + ' to give a clue.'
          : data.submitted + ' of ' + data.eligible + ' guesses locked.';
    write(get('wavelength-message'), (data.cancelled_previous && cluePhase
      ? 'The previous clue giver left. A new round has started. ' : '') + message);
    write(get('wavelength-low'), data.low);
    write(get('wavelength-high'), data.high);

    const clue = get('wavelength-clue');
    clue.hidden = !data.clue_mode;
    write(clue, data.clue_mode === 'verbal' ? data.clue_giver + ' gave a clue aloud.'
      : data.clue ? 'Clue: ' + data.clue : '');
    const target = get('wavelength-target');
    target.hidden = !Number.isInteger(data.target);
    write(target, target.hidden ? '' : (results ? 'Target: ' : 'Your secret target: ') + data.target);

    get('wavelength-clue-form').hidden = !cluePhase || !data.is_clue_giver;
    clueInput.disabled = blocked;
    get('wavelength-send').disabled = blocked;
    get('wavelength-verbal').disabled = blocked;
    get('wavelength-guess-tools').hidden = !canGuess;
    input.disabled = review.disabled = !adjustable || reviewed !== undefined;
    lock.disabled = !adjustable;
    input.value = String(selected);
    write(get('wavelength-value'), String(selected));
    const locked = get('wavelength-locked');
    locked.hidden = !guessing || !Number.isInteger(data.own_guess);
    write(locked, locked.hidden ? '' : 'Your locked guess: ' + data.own_guess);

    get('wavelength-round-results').hidden = !results;
    const next = get('wavelength-next');
    next.hidden = !results || !host;
    next.disabled = blocked || game.request?.status === 'pending';
    if (results && resultKey !== key) {
      resultKey = key;
      get('wavelength-round-scores').replaceChildren(...data.results.map((player) => {
        const row = document.createElement('li');
        const name = document.createElement('strong');
        const details = document.createElement('small');
        name.textContent = player.nickname;
        details.textContent = (player.clue_giver ? 'Clue giver' : player.guess === null
          ? 'No guess' : 'Guess ' + player.guess + ' · ' + player.distance + ' away')
          + ' · +' + player.points + ' pts · ' + player.score + ' total';
        row.append(name, details);
        return row;
      }));
      get('wavelength-standings').replaceChildren(...gameStandingRows(data.standings));
    }

    dial.render({
      pointer: canGuess ? selected : guessing ? data.own_guess : null,
      target: data.target,
      guesses: results ? data.results.filter((row) => row.guess !== null).map((row) => row.guess) : [],
      adjustable: adjustable && reviewed === undefined
    });
  }

  return { render, close };
}

