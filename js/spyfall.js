const spyfallCategories = {
  transport: 'Transportation',
  food: 'Food & Dining',
  education: 'Education',
  shopping: 'Shopping & Services',
  entertainment: 'Entertainment',
  health: 'Healthcare & Emergency',
  leisure: 'Leisure & Outdoors',
  workplace: 'Workplace & Accommodation'
};

function createSpyfallGuess(onGuess) {
  const get = (id) => document.getElementById(id);
  const openButton = get('spyfall-guess');
  const panel = get('spyfall-guess-panel');
  const input = get('spyfall-search');
  const list = get('spyfall-options');
  const confirm = get('spyfall-guess-confirm');
  const choice = get('spyfall-choice');
  let options;
  let round;
  let picked;
  let blocked;

  function updateChoice() {
    choice.textContent = picked ? 'Selected: ' + picked.name : '';
    confirm.disabled = blocked || !picked;
    for (const button of list.querySelectorAll('button')) {
      button.setAttribute('aria-pressed', String(button.dataset.location === picked?.id));
      button.disabled = blocked;
    }
  }

  function renderOptions() {
    const filter = input.value.trim().toLowerCase();
    const matches = options?.locations.filter((location) => location.name.toLowerCase().includes(filter)) || [];
    list.replaceChildren(...matches.map((location) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.location = location.id;
      button.textContent = location.name;
      button.addEventListener('click', () => {
        picked = location;
        updateChoice();
      });
      return button;
    }));
    if (!matches.length) {
      const empty = document.createElement('p');
      empty.textContent = 'No matching locations.';
      list.append(empty);
    }
    updateChoice();
  }

  function hide(restoreFocus = false) {
    panel.hidden = true;
    openButton.setAttribute('aria-expanded', 'false');
    picked = null;
    input.value = '';
    list.replaceChildren();
    updateChoice();
    if (restoreFocus && !openButton.hidden) openButton.focus();
  }

  openButton.addEventListener('click', () => {
    if (!options || blocked) return;
    get('spyfall-guess-category').textContent = 'Category: ' + spyfallCategories[options.category];
    renderOptions();
    panel.hidden = false;
    openButton.setAttribute('aria-expanded', 'true');
    input.focus();
  });
  input.addEventListener('input', renderOptions);
  get('spyfall-guess-cancel').addEventListener('click', () => hide(true));
  panel.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      hide(true);
    }
  });
  confirm.addEventListener('click', () => {
    if (!picked || confirm.disabled || panel.hidden) return;
    const location = picked.id;
    hide(true);
    onGuess(location);
  });

  return {
    render(data, busy, roundKey) {
      if ((!data || round !== roundKey) && !panel.hidden) hide();
      options = data;
      blocked = busy;
      round = roundKey;
      openButton.hidden = !options;
      openButton.disabled = busy;
      input.disabled = busy;
      updateChoice();
    },
    close() {
      options = null;
      round = null;
      openButton.hidden = true;
      hide();
    }
  };
}

