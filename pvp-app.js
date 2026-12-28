(function () {
  const pvp = window.DisciplinePvp;
  const STORAGE_KEY = 'discipline-pvp-state-v1';
  let state = loadState();
  let toastTimeout;

  const elements = {
    setupPanel: document.getElementById('setup-panel'),
    matchPanel: document.getElementById('match-panel'),
    resultPanel: document.getElementById('result-panel'),
    setupForm: document.getElementById('setup-form'),
    player1Name: document.getElementById('player-1-name'),
    player2Name: document.getElementById('player-2-name'),
    taskCount: document.getElementById('task-count'),
    resetButton: document.getElementById('reset-button'),
    rematchButton: document.getElementById('rematch-button'),
    settingsButton: document.getElementById('settings-button'),
    resultTitle: document.getElementById('result-title'),
    resultMeta: document.getElementById('result-meta'),
    toast: document.getElementById('toast'),
    playerCards: [
      document.getElementById('player-card-0'),
      document.getElementById('player-card-1')
    ],
    playerNames: [
      document.getElementById('player-name-0'),
      document.getElementById('player-name-1')
    ],
    playerTimes: [
      document.getElementById('player-time-0'),
      document.getElementById('player-time-1')
    ],
    playerSteps: [
      document.getElementById('player-step-0'),
      document.getElementById('player-step-1')
    ],
    playerTasks: [
      document.getElementById('player-task-0'),
      document.getElementById('player-task-1')
    ],
    playerProgress: [
      document.getElementById('player-progress-0'),
      document.getElementById('player-progress-1')
    ]
  };

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        return pvp.createInitialState();
      }
      const parsed = JSON.parse(raw);
      if (!parsed || parsed.version !== 1 || !Array.isArray(parsed.playerNames) || parsed.playerNames.length !== 2) {
        return pvp.createInitialState();
      }
      if (!['setup', 'running', 'finished'].includes(parsed.phase)) {
        return pvp.createInitialState();
      }
      if (parsed.phase !== 'setup') {
        const validMatch = Array.isArray(parsed.tasks) && parsed.tasks.length > 0
          && Array.isArray(parsed.players) && parsed.players.length === 2
          && typeof parsed.startedAt === 'number';
        if (!validMatch) {
          return pvp.createInitialState();
        }
      }
      if (parsed.phase === 'finished' && parsed.winner !== 0 && parsed.winner !== 1) {
        return pvp.createInitialState();
      }
      return parsed;
    } catch {
      return pvp.createInitialState();
    }
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      return;
    }
  }

  function showToast(message) {
    elements.toast.textContent = message;
    elements.toast.classList.add('visible');
    clearTimeout(toastTimeout);
    toastTimeout = setTimeout(() => elements.toast.classList.remove('visible'), 2400);
  }

  function formatTime(seconds) {
    return `${seconds.toFixed(1)} с`;
  }

  function formatSteps(count) {
    const lastTwo = count % 100;
    const last = count % 10;
    if (last === 1 && lastTwo !== 11) {
      return `${count} шаг`;
    }
    if (last >= 2 && last <= 4 && (lastTwo < 12 || lastTwo > 14)) {
      return `${count} шага`;
    }
    return `${count} шагов`;
  }

  function renderPlayers() {
    state.players.forEach((player, index) => {
      const task = pvp.getCurrentTask(state, index);
      const card = elements.playerCards[index];
      const completeButton = card.querySelector('button[data-action="complete"]');
      const penaltyButton = card.querySelector('button[data-action="penalty"]');
      const disabled = state.phase !== 'running' || player.finished;

      elements.playerNames[index].textContent = player.name;
      elements.playerTimes[index].textContent = formatTime(pvp.getElapsed(state, index));
      elements.playerSteps[index].textContent = player.finished
        ? `Финиш: ${formatTime(player.finishTime)}`
        : `Шаг ${player.currentStep + 1} из ${state.tasks.length}`;
      elements.playerTasks[index].textContent = task ? task.title : 'Ритуал завершён';
      elements.playerProgress[index].max = state.tasks.length;
      elements.playerProgress[index].value = player.currentStep;
      completeButton.disabled = disabled;
      penaltyButton.disabled = disabled;
      completeButton.textContent = player.finished ? 'Финиш' : 'Готово';
      card.classList.toggle('finished', player.finished);
    });
  }

  function render() {
    const setup = state.phase === 'setup';
    elements.setupPanel.hidden = !setup;
    elements.matchPanel.hidden = setup;
    elements.resultPanel.hidden = state.phase !== 'finished';

    if (setup) {
      elements.player1Name.value = state.playerNames[0];
      elements.player2Name.value = state.playerNames[1];
      elements.taskCount.value = String(state.taskCount);
      return;
    }

    renderPlayers();
    if (state.phase === 'finished') {
      const winner = state.players[state.winner];
      elements.resultTitle.textContent = `${winner.name} побеждает!`;
      elements.resultMeta.textContent = `Финиш за ${formatTime(winner.finishTime)} · ${formatSteps(state.tasks.length)}`;
    }
  }

  function updateTimers() {
    if (state.phase !== 'running') {
      return;
    }
    state.players.forEach((player, index) => {
      elements.playerTimes[index].textContent = formatTime(pvp.getElapsed(state, index));
    });
  }

  elements.setupForm.addEventListener('submit', event => {
    event.preventDefault();
    pvp.setPlayerNames(state, [elements.player1Name.value, elements.player2Name.value]);
    pvp.setTaskCount(state, elements.taskCount.value);
    if (pvp.startMatch(state)) {
      saveState();
      render();
      showToast('Матч начался. Поехали!');
    }
  });

  elements.matchPanel.addEventListener('click', event => {
    const button = event.target.closest('button[data-player][data-action]');
    if (!button) {
      return;
    }
    const playerIndex = Number(button.dataset.player);
    const player = pvp.getPlayer(state, playerIndex);
    if (!player) {
      return;
    }

    if (button.dataset.action === 'complete') {
      const result = pvp.completeStep(state, playerIndex);
      if (!result) {
        showToast('Действие пока недоступно.');
        return;
      }
      saveState();
      render();
      if (result.finished) {
        showToast(`${state.players[state.winner].name} побеждает!`);
      } else {
        showToast(`Шаг ${player.currentStep}/${state.tasks.length} засчитан.`);
      }
      return;
    }

    if (button.dataset.action === 'penalty' && pvp.addPenalty(state, playerIndex, 5)) {
      saveState();
      render();
      showToast(`${player.name}: +5 сек.`);
    }
  });

  elements.resetButton.addEventListener('click', () => {
    if (state.phase === 'running' && !window.confirm('Завершить текущий матч?')) {
      return;
    }
    pvp.resetMatch(state);
    saveState();
    render();
  });

  elements.rematchButton.addEventListener('click', () => {
    if (pvp.startMatch(state)) {
      saveState();
      render();
      showToast('Реванш начался!');
    }
  });

  elements.settingsButton.addEventListener('click', () => {
    pvp.resetMatch(state);
    saveState();
    render();
  });

  render();
  updateTimers();
  setInterval(updateTimers, 100);
})();
