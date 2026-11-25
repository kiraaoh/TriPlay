const forbiddenDifficultyLabels = {
  easy: 'Easy', medium: 'Medium', hard: 'Hard', mixed: 'Mixed'
};

function createForbiddenCard(tap) {
  const panel = document.getElementById('forbidden-play');
  const button = document.getElementById('forbidden-card');
  const kicker = document.getElementById('forbidden-kicker');
  const action = document.getElementById('forbidden-action');
  const prompt = document.getElementById('forbidden-prompt');
  const level = document.getElementById('forbidden-level');
  let currentCard;
  let lastTap = -Infinity;

  function setText(element, value) {
    if (element.textContent !== value) element.textContent = value;
  }

  button.addEventListener('click', () => {
    const now = performance.now();
    if (!currentCard || button.disabled || now - lastTap < 350) return;
    lastTap = now;
    tap(currentCard.revision, !currentCard.revealed);
  });

  return {
    render(game, blocked) {
      panel.hidden = game.number !== 2;
      if (panel.hidden) return;

      currentCard = game.forbidden_card;
      const difficulty = forbiddenDifficultyLabels[game.forbidden_difficulty] || 'Mixed';
      setText(level, difficulty + ' difficulty');
      button.disabled = blocked || !currentCard;
      const revealed = currentCard?.revealed;
      const text = revealed ? currentCard.action
        : currentCard ? 'Tap to Reveal' : 'Waiting for a card';
      setText(kicker, revealed ? 'TRY NOT TO…' : currentCard ? 'FACE YOUR PHONE OUTWARD' : '');
      setText(action, text);
      action.dataset.length = text.length > 40 ? 'long' : text.length > 24 ? 'medium' : 'short';
      setText(prompt, revealed ? 'Tap when caught'
        : currentCard ? 'Let the other players see your screen. Don’t look at it yourself.'
        : game.request?.status === 'pending' ? 'You’ll get a card after the current vote ends.' : 'Waiting for the game to deal your card.');
    },
    close() {
      currentCard = null;
      lastTap = -Infinity;
      action.textContent = '';
    }
  };
}

function createForbiddenResults() {
  const winners = document.getElementById('forbidden-winners');
  const rankings = document.getElementById('forbidden-rankings');
  const confetti = document.getElementById('forbidden-confetti');
  let displayed;

  return (result) => {
    if (displayed === result.id) return;
    displayed = result.id;
    const firstPlace = result.rankings.filter((player) => player.rank === 1);
    const names = firstPlace.map((player) => player.nickname);
    winners.textContent = (names.length > 1 ? 'Joint winners: ' : 'Winner: ') + names.join(', ');

    rankings.replaceChildren(...result.rankings.map((player) => {
      const row = document.createElement('li');
      const rank = document.createElement('span');
      const name = document.createElement('strong');
      const score = document.createElement('span');
      rank.textContent = '#' + player.rank;
      name.textContent = player.nickname;
      score.textContent = player.failures + (player.failures === 1 ? ' failure' : ' failures');
      row.append(rank, name, score);
      return row;
    }));

    celebrateResult(confetti);
  };
}

