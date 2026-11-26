function createRoomHistory(games, request, requestStatistics) {
  const dialog = document.getElementById('room-history');
  const title = document.getElementById('room-history-title');
  const status = document.getElementById('room-history-status');
  const list = document.getElementById('room-history-entries');
  const more = document.getElementById('room-history-more');
  const back = document.getElementById('room-history-back');
  const tabs = [...dialog.querySelectorAll('[role="tab"]')];
  const statsStatus = document.getElementById('records-statistics-status');
  const retryStats = document.getElementById('records-statistics-retry');
  const playerSelect = document.getElementById('records-player-select');
  const playerDetails = document.getElementById('records-player-details');
  const championList = document.getElementById('records-champion-list');
  let activeTab = 0;
  const reasons = {
    natural_result: 'Natural result', natural_match: 'Matching answers',
    approved_end: 'Unanimous end', approved_restart: 'Unanimous restart',
    insufficient_players: 'Too few eligible players', room_expired: 'Room expired'
  };
  const metrics = { points: 'points', failures: 'failures', votes: 'votes received' };
  const date = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });
  let opened;
  let cursor;
  let busy;

  function paragraph(text) {
    const p = document.createElement('p');
    p.textContent = text;
    return p;
  }

  function renderAttempt(attempt) {
    const details = document.createElement('details');
    details.className = 'undercover-details';
    const summary = document.createElement('summary');
    const game = games[attempt.game_number - 1];
    const mode = attempt.mode ? ' · ' + (attempt.mode === 'freedom' ? 'Freedom' : 'Category') : '';
    summary.textContent = game.icon + ' ' + game.name + mode + ' · ' +
      attempt.status[0].toUpperCase() + attempt.status.slice(1);
    details.append(summary, paragraph(date.format(new Date(attempt.started_at)) + ' → ' +
      date.format(new Date(attempt.ended_at)) + ' · ' + (reasons[attempt.reason] || 'Ended')));
    details.append(paragraph(attempt.scoring === 'none' ? 'No points system.' : 'Scoring: ' + metrics[attempt.scoring]));
    if (attempt.rounds) details.append(paragraph('Rounds taken: ' + attempt.rounds));
    if (attempt.winning_team) details.append(paragraph('Winning team: ' + attempt.winning_team));
    const winners = attempt.participants.filter(p => p.winner);
    if (winners.length) {
      const label = winners.length > 1 ? 'Winners: ' : 'Winner: ';
      details.append(paragraph(label + winners.map(p => p.nickname).join(', ')));
    } else if (attempt.game_number === 8 && attempt.status === 'completed') {
      details.append(paragraph('No winner.'));
    }
    const rows = document.createElement('ul');
    for (const player of attempt.participants) {
      const li = document.createElement('li');
      const pieces = [player.rank ? '#' + player.rank + ' ' + player.nickname : player.nickname];
      if (player.role) pieces.push(player.role);
      if (player.value !== null) pieces.push(player.value + ' ' + metrics[attempt.scoring]);
      if (player.matching_word !== null) pieces.push('Matched “' + player.matching_word + '”');
      if (player.winner) pieces.push('Winner');
      li.textContent = pieces.join(' · ');
      rows.append(li);
    }
    details.append(rows);
    return details;
  }

  async function load() {
    if (!opened || busy) return;
    const current = opened;
    busy = true;
    more.disabled = true;
    status.textContent = cursor ? 'Loading more attempts…' : 'Loading room history…';
    try {
      const result = await request(current, cursor);
      if (opened !== current) return;
      if (result.status !== 'ok') {
        list.replaceChildren();
        more.hidden = true;
        status.textContent = 'Room history is unavailable for this membership.';
        return;
      }
      if (result.total !== null) current.total = result.total;
      if (!cursor) list.replaceChildren();
      list.append(...result.attempts.map(renderAttempt));
      cursor = result.attempts.at(-1) || cursor;
      status.textContent = current.total ? current.total + (current.total === 1 ? ' recorded attempt' : ' recorded attempts')
        : 'No game attempts have ended yet.';
      more.textContent = 'Load More';
      more.hidden = !result.has_more;
    } catch {
      if (opened !== current) return;
      status.textContent = 'Could not load room history.';
      more.textContent = 'Retry';
      more.hidden = false;
    } finally {
      if (opened === current) {
        busy = false;
        more.disabled = false;
      }
    }
  }

  function playerLabel(player) {
    const identity = player.nickname_number ? ' · Membership ' + player.nickname_number : '';
    return player.nickname + identity + (player.departed ? ' · Departed' : ' · Current') +
      (player.is_viewer ? ' · You' : '');
  }

  function renderPlayer() {
    const player = opened?.statistics?.find(item => item.player_id === playerSelect.value);
    playerDetails.replaceChildren();
    if (!player) return;
    const facts = document.createElement('dl');
    facts.className = 'records-facts';
    for (const [label, value] of [
      ['Membership', player.departed ? 'Departed' : 'Current'],
      ['Recorded attempts', player.attempts], ['Overall wins', player.wins],
      ['Win rate', player.win_rate === null ? 'N/A' : Number(player.win_rate).toFixed(1) + '%'],
      ['Eligible competitive games', player.eligible_games], ['Completed', player.completed],
      ['Restarted', player.restarted], ['Abandoned', player.abandoned]
    ]) {
      const item = document.createElement('div');
      const term = document.createElement('dt');
      const description = document.createElement('dd');
      term.textContent = label;
      description.textContent = value;
      item.append(term, description);
      facts.append(item);
    }
    playerDetails.append(facts);
    if (!player.games.length) {
      playerDetails.append(paragraph('No recorded attempts for this membership.'));
      return;
    }
    for (const record of player.games) {
      const game = games[record.game_number - 1];
      const details = document.createElement('details');
      details.className = 'undercover-details';
      const summary = document.createElement('summary');
      const mode = record.mode === 'freedom' ? ' · Freedom' : record.mode === 'category' ? ' · Category' : '';
      summary.textContent = game.icon + ' ' + game.name + mode + ' · ' + record.attempts +
        (record.attempts === 1 ? ' attempt' : ' attempts');
      details.append(summary);
      if (record.scoring === 'none') details.append(paragraph('No points system.'));
      else {
        const unit = metrics[record.scoring];
        details.append(paragraph('Total ' + unit + ': ' + record.total + ' · ' +
          'Completed games: ' + record.completed_total + ' · Partial attempts: ' + record.partial_total));
      }
      if ([1, 2, 5, 6, 8].includes(record.game_number)) {
        details.append(paragraph('Wins: ' + record.wins + ' · Shared wins: ' + record.shared_wins));
      }
      if (record.game_number === 1 || record.game_number === 5) {
        const opponents = record.game_number === 1 ? 'Undercover wins: ' + record.undercover_wins
          : 'Spy wins: ' + record.spy_wins;
        details.append(paragraph('Innocent wins: ' + record.innocent_wins + ' · ' + opponents));
      }
      if (record.fewest_rounds !== null) details.append(paragraph('Fewest rounds to a win: ' + record.fewest_rounds));
      playerDetails.append(details);
    }
  }

  function renderStatistics(players) {
    playerSelect.replaceChildren(...players.map(player => {
      const option = document.createElement('option');
      option.value = player.player_id;
      option.textContent = playerLabel(player);
      option.selected = player.is_viewer;
      return option;
    }));
    renderPlayer();
    championList.replaceChildren(...players.map(player => {
      const row = document.createElement('li');
      row.dataset.viewer = String(player.is_viewer);
      const crown = player.champion_rank === 1 && player.wins > 0 ? '👑 ' : '';
      const name = document.createElement('strong');
      name.textContent = crown + '#' + player.champion_rank + ' ' + playerLabel(player);
      row.append(name, paragraph(player.wins + (player.wins === 1 ? ' win' : ' wins')));
      return row;
    }));
    document.getElementById('records-no-champion').hidden = players.some(player => player.wins > 0);
  }

  async function loadStatistics() {
    const current = opened;
    if (!current || current.statistics || current.loadingStats) return;
    current.loadingStats = true;
    retryStats.hidden = true;
    statsStatus.textContent = 'Loading room statistics…';
    try {
      const result = await requestStatistics(current);
      if (opened !== current) return;
      if (result.status !== 'ok') {
        statsStatus.textContent = 'Room statistics are unavailable for this membership.';
        return;
      }
      current.statistics = result.players;
      statsStatus.textContent = result.players.length ? '' : 'No player records yet.';
      renderStatistics(result.players);
    } catch {
      if (opened !== current) return;
      statsStatus.textContent = 'Could not load room statistics.';
      retryStats.hidden = activeTab === 0;
      current.statsFailed = true;
    } finally {
      current.loadingStats = false;
    }
  }

  function selectTab(index, focus = false) {
    activeTab = index;
    tabs.forEach((tab, i) => {
      tab.setAttribute('aria-selected', String(i === index));
      tab.tabIndex = i === index ? 0 : -1;
      document.getElementById(tab.getAttribute('aria-controls')).hidden = i !== index;
    });
    if (focus) tabs[index].focus();
    statsStatus.hidden = index === 0;
    retryStats.hidden = index === 0 || !opened?.statsFailed || Boolean(opened.statistics);
    if (index !== 0 && !opened?.statsFailed) void loadStatistics();
  }

  tabs.forEach((tab, i) => {
    tab.addEventListener('click', () => selectTab(i));
    tab.addEventListener('keydown', event => {
      const direction = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
      if (!direction && event.key !== 'Home' && event.key !== 'End') return;
      event.preventDefault();
      selectTab(event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1
        : (i + direction + tabs.length) % tabs.length, true);
    });
  });
  playerSelect.addEventListener('change', renderPlayer);
  retryStats.addEventListener('click', () => {
    if (opened) opened.statsFailed = false;
    void loadStatistics();
  });

  function close() {
    opened = null;
    if (dialog.open) dialog.close();
  }

  dialog.addEventListener('close', () => { if (!dialog.open) opened = null; });
  back.addEventListener('click', close);
  more.addEventListener('click', load);
  return {
    open(session) {
      if (dialog.open || typeof dialog.showModal !== 'function') return;
      const game = session.state?.game;
      opened = { session, gameId: game?.id, generation: game?.generation };
      cursor = null;
      busy = false;
      more.hidden = true;
      list.replaceChildren();
      playerSelect.replaceChildren();
      playerDetails.replaceChildren();
      championList.replaceChildren();
      document.getElementById('records-no-champion').hidden = true;
      selectTab(0);
      title.textContent = 'Room ' + session.code + ' history';
      back.textContent = game ? 'Back to Game' : 'Back to Lobby';
      dialog.showModal();
      title.focus();
      void load();
    },
    reconcile(session) {
      const game = session.state?.game;
      if (opened && (opened.session !== session || opened.gameId !== game?.id ||
        opened.generation !== game?.generation || session.reconnecting)) close();
    },
    close
  };
}
