const undercoverCategories = {
  "food": "Food & Drinks",
  "animals": "Animals",
  "places": "Places",
  "occupations": "Occupations",
  "technology": "Technology",
  "household": "Household Items",
  "sports": "Sports & Activities",
  "transport": "Transportation",
  "clothing": "Clothing & Accessories",
  "nature": "Nature",
  "entertainment": "Entertainment",
  "singapore": "Singapore"
};

function undercoverTally(result, summary, list) {
  summary.textContent = !result ? '' : result.eliminated
    ? result.eliminated + ' was eliminated.'
    : 'No player was eliminated. The vote tied or received no valid votes.';
  list.replaceChildren(...(result?.tally || []).map((item) => {
    const row = document.createElement('li');
    row.textContent = item.nickname + ' · ' + item.votes;
    return row;
  }));
}

function celebrateResult(element) {
  element.replaceChildren(...Array.from({ length: 18 }, (_, index) => {
    const piece = document.createElement('span');
    piece.style.left = (3 + index * 5.5) + '%';
    piece.style.setProperty('--delay', ((index * 47) % 280) + 'ms');
    return piece;
  }));
}

function createUndercoverResults() {
  let displayed;
  const get = (id) => document.getElementById(id);
  return (result) => {
    if (displayed === result.id) return;
    displayed = result.id;
    const spyfall = result.game_number === 5;
    get('undercover-results-title').textContent = spyfall ? 'Spyfall results' : 'Undercover results';
    get('undercover-winner').textContent = result.winner === 'innocents' ? 'Innocents win!'
      : result.winner === 'undercover' ? 'Undercover wins!'
        : result.winner === 'spy' ? 'Spy wins!' : 'The group ended the game.';
    get('undercover-identity').textContent = spyfall ? 'Spy: ' + result.spy : 'Undercover: ' + result.undercover;
    get('spyfall-final-location').textContent = spyfall
      ? 'Location: ' + result.location + (result.guess ? ' · Spy’s guess: ' + result.guess : '') : '';
    get('undercover-results-content-title').textContent = spyfall ? 'Original roles' : 'Secret words';
    const items = spyfall ? result.roles.map((player) => player.nickname + ' · ' + player.role) : result.words;
    get('undercover-words').replaceChildren(...items.map((value) => {
      const item = document.createElement('li');
      item.textContent = value;
      return item;
    }));
    undercoverTally(result.last_vote, get('undercover-final-vote'), get('undercover-final-tally'));
    if (result.winner) celebrateResult(get('undercover-confetti'));
  };
}

function createVotingSkip({ button, panel, cancel, start, onStart }) {
  let round;

  function toggle(open) {
    panel.hidden = !open;
    button.setAttribute('aria-expanded', String(open));
  }

  function cancelConfirmation() {
    toggle(false);
    button.focus();
  }

  button.addEventListener('click', () => {
    toggle(true);
    cancel.focus();
  });
  cancel.addEventListener('click', cancelConfirmation);
  panel.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      cancelConfirmation();
    }
  });
  start.addEventListener('click', () => {
    if (start.disabled || panel.hidden) return;
    cancelConfirmation();
    onStart();
  });

  return {
    render(available, blocked, roundKey) {
      if (!available || roundKey !== round) toggle(false);
      round = roundKey;
      button.hidden = !available;
      button.disabled = blocked;
      start.disabled = blocked;
    },
    close() {
      round = null;
      button.hidden = true;
      toggle(false);
    }
  };
}

const countdownWarning = (() => {
  let audio;

  function unlockAudio() {
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio || muted) return;
    try {
      audio ||= new Audio();
      if (audio.state === 'suspended') void audio.resume().catch(() => {});
    } catch {
      // Some browsers reserve audio for explicit interaction.
    }
  }

  function beep() {
    if (!audio || audio.state !== 'running' || muted || document.hidden) return;
    const now = audio.currentTime;
    const tone = audio.createOscillator();
    const volume = audio.createGain();
    tone.frequency.value = 620;
    volume.gain.setValueAtTime(.09, now);
    volume.gain.exponentialRampToValueAtTime(.001, now + .12);
    tone.connect(volume);
    volume.connect(audio.destination);
    tone.onended = () => { tone.disconnect(); volume.disconnect(); };
    tone.start(now);
    tone.stop(now + .13);
  }

  function createPhaseWarning() {
    let phase;
    let lastSecond;
    return (key, seconds) => {
      if (key !== phase) {
        phase = key;
        lastSecond = 11;
      }
      if (seconds > 0 && seconds < lastSecond) {
        lastSecond = seconds;
        beep();
      }
    };
  }

  return { unlock: unlockAudio, createPhaseWarning };
})();

function createUndercoverScreen({ act, refresh }) {
  const get = (id) => document.getElementById(id);
  const panel = get('undercover-play');
  const card = get('undercover-card');
  const confirm = get('undercover-confirm');
  const clock = get('undercover-clock');
  const targets = get('undercover-targets');
  const guess = createSpyfallGuess((target) => submit('guess', target));
  const votingSkip = createVotingSkip({
    button: get('undercover-skip'),
    panel: get('undercover-skip-confirm'),
    cancel: get('undercover-skip-cancel'),
    start: get('undercover-skip-start'),
    onStart: () => {
      if (data) void act('triplay_skip_discussion', { p_turn: data.turn });
    }
  });
  let data;
  let timer;
  let clockSample;
  const warn = countdownWarning.createPhaseWarning();
  let lastRefresh = -Infinity;
  let memberKey;
  let targetKey;
  let resultKey;

  function setText(el, value) {
    if (el.textContent !== value) el.textContent = value;
  }

  function submit(action, target = null) {
    if (!data) return;
    countdownWarning.unlock();
    void act('triplay_undercover_action', {
      p_turn: data.turn, p_action: action, p_target: target
    });
  }

  card.addEventListener('click', () => submit(data.card.visible ? 'hide' : 'show'));
  confirm.addEventListener('click', () => submit('confirm'));

  function close() {
    clearInterval(timer);
    votingSkip.close();
    guess.close();
    data = null;
    clockSample = null;
    lastRefresh = -Infinity;
    memberKey = targetKey = resultKey = null;
    get('undercover-secret').textContent = '';
    get('undercover-card-label').textContent = '';
    get('undercover-tally-panel').open = false;
  }

  function render(game, { blocked, reconnecting, playerId, host }) {
    const spyfall = game.number === 5;
    panel.hidden = game.number !== 1 && !spyfall;
    if (panel.hidden) return;
    const roundLabel = spyfall ? 'Spyfall round' : 'Undercover round';
    if (panel.getAttribute('aria-label') !== roundLabel) panel.setAttribute('aria-label', roundLabel);
    data = game.undercover;
    if (!data) { panel.hidden = true; return; }
    const viewing = data.phase === 'undercover_cards';
    const discussion = data.phase === 'undercover_discussion';
    const voting = data.phase === 'undercover_voting';
    const roundKey = [game.id, game.generation, data.turn].join(':');
    votingSkip.render(discussion && host, blocked, roundKey);
    guess.render(spyfall && discussion ? data.spyfall_options : null, blocked, roundKey);

    setText(get('undercover-phase'), 'Round ' + data.turn + ' · '
      + (viewing ? 'Check your card' : discussion ? 'Discussion' : 'Voting'));
    const ownTarget = data.remaining.find((player) => player.id === data.own_vote);
    setText(get('undercover-progress'), viewing
      ? data.card ? data.confirmations + ' of ' + data.remaining.length + ' confirmed.'
        : 'You’re spectating until the next game starts.'
      : discussion ? spyfall ? 'Ask questions to identify the spy without revealing the location.'
        : 'Discuss in person. Keep your own card secret.'
        : data.votes + ' of ' + data.required_votes + ' votes received.'
          + (data.own_vote ? ' Your vote is recorded' + (ownTarget ? ' for ' + ownTarget.nickname : '') + '.'
            : !data.can_vote ? ' You can watch this vote.' : ''));

    card.hidden = !data.card;
    card.disabled = blocked || !data.card;
    const visible = data.card?.visible;
    const spy = spyfall && data.card?.role === 'spy';
    const isUndercover = !spyfall && data.card?.role === 'undercover';
    const hiddenLabel = discussion && spyfall ? 'View My Card' : 'Tap to reveal';
    setText(get('undercover-card-label'), visible
      ? spy ? 'You are the Spy' : isUndercover ? 'You are Undercover'
        : spyfall ? 'Your role: ' + data.card.role : 'Your secret word'
      : hiddenLabel);
    setText(get('undercover-secret'), visible
      ? spy ? (spyfallCategories[data.card.category] || '')
        : isUndercover ? (undercoverCategories[data.card.category] || '')
          : spyfall ? data.card.location : (data.card.word || '')
      : '');
    setText(get('undercover-card-prompt'), visible
      ? spy || isUndercover ? 'Category · Tap to hide' : 'Tap to hide'
      : spyfall ? 'Keep your identity secret.' : 'Keep this screen facing you');
    confirm.hidden = !viewing || !data.card || Boolean(data.card.confirmed);
    confirm.disabled = blocked || !visible;

    const nextMemberKey = JSON.stringify(data.remaining);
    if (memberKey !== nextMemberKey) {
      memberKey = nextMemberKey;
      get('undercover-members').replaceChildren(...data.remaining.map((player) => {
        const row = document.createElement('li');
        row.textContent = player.nickname + (player.online ? '' : ' · Offline');
        return row;
      }));
    }
    get('undercover-voting').hidden = !voting || !data.can_vote;
    const nextTargetKey = voting && data.can_vote ? nextMemberKey + playerId : '';
    if (targetKey !== nextTargetKey) {
      targetKey = nextTargetKey;
      targets.replaceChildren(...(nextTargetKey ? data.remaining.filter((player) => player.id !== playerId).map((player) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = player.nickname;
        button.addEventListener('click', () => submit('vote', player.id));
        return button;
      }) : []));
    }
    for (const button of targets.children) button.disabled = blocked;

    const nextResultKey = data.last_vote ? game.generation + ':' + data.last_vote.round : null;
    get('undercover-tally-panel').hidden = !data.last_vote;
    if (nextResultKey !== resultKey) {
      resultKey = nextResultKey;
      undercoverTally(data.last_vote, get('undercover-elimination'), get('undercover-tally'));
      get('undercover-tally-panel').open = Boolean(data.last_vote);
    }

    clearInterval(timer);
    clock.hidden = !(data.deadline && (discussion || voting));
    if (clock.hidden) return;
    const phaseKey = game.id + ':' + game.generation + ':' + data.turn + ':' + data.phase;
    if (clockSample?.phase !== phaseKey || clockSample.serverTime !== game.server_time) {
      clockSample = {
        phase: phaseKey, serverTime: game.server_time,
        deadline: performance.now() + Date.parse(data.deadline) - Date.parse(game.server_time)
      };
    }

    function tick() {
      const now = performance.now();
      const seconds = Math.max(0, Math.ceil((clockSample.deadline - now) / 1000));
      setText(clock, Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0'));
      const warning = discussion && seconds <= 10;
      clock.dataset.warning = String(warning);
      if (warning && !reconnecting) warn(phaseKey, seconds);
      if (!seconds && !reconnecting && now - lastRefresh > 1700) {
        lastRefresh = now;
        queueMicrotask(refresh);
      }
    }
    tick();
    timer = setInterval(tick, 200);
  }

  return { render, close };
}

