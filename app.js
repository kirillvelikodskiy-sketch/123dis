(function () {
  const game = window.DisciplineGame;
  const STORAGE_KEY = 'discipline-quest-state-v1';
  let state = loadState();
  let logEntries = ['Новая игра началась. Выберите первое задание.'];
  let toastTimeout;

  const elements = {
    level: document.getElementById('level'),
    xp: document.getElementById('xp'),
    coins: document.getElementById('coins'),
    energy: document.getElementById('energy'),
    energyBar: document.getElementById('energy-bar'),
    streak: document.getElementById('streak'),
    completed: document.getElementById('completed'),
    currentStatus: document.getElementById('current-status'),
    currentEmpty: document.getElementById('current-empty'),
    currentActive: document.getElementById('current-active'),
    currentTitle: document.getElementById('current-title'),
    currentMeta: document.getElementById('current-meta'),
    timer: document.getElementById('timer'),
    timerProgress: document.getElementById('timer-progress'),
    toggleTimer: document.getElementById('toggle-timer'),
    giveUpButton: document.getElementById('give-up-button'),
    taskList: document.getElementById('task-list'),
    restButton: document.getElementById('rest-button'),
    upgradeList: document.getElementById('upgrade-list'),
    eventLog: document.getElementById('event-log'),
    resetButton: document.getElementById('reset-button'),
    toast: document.getElementById('toast')
  };

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        return game.createInitialState();
      }
      const parsed = JSON.parse(raw);
      if (!parsed || parsed.version !== 1 || !Array.isArray(parsed.tasks) || !parsed.upgrades) {
        return game.createInitialState();
      }
      if (parsed.currentTaskId !== null && !game.getTask(parsed)) {
        parsed.currentTaskId = null;
        parsed.timeLeft = 0;
        parsed.timerRunning = false;
        parsed.endsAt = null;
      }
      return parsed;
    } catch {
      return game.createInitialState();
    }
  }

  function saveState() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }

  function showToast(message) {
    elements.toast.textContent = message;
    elements.toast.classList.add('visible');
    clearTimeout(toastTimeout);
    toastTimeout = setTimeout(() => elements.toast.classList.remove('visible'), 2400);
  }

  function addLog(message, notify = false) {
    logEntries.unshift(message);
    logEntries = logEntries.slice(0, 7);
    if (notify) {
      showToast(message);
    }
  }

  function formatTime(seconds) {
    const minutes = Math.floor(seconds / 60);
    const rest = seconds % 60;
    return `${minutes}:${String(rest).padStart(2, '0')}`;
  }

  function renderStats() {
    elements.level.textContent = String(state.level);
    elements.xp.textContent = `${state.xp} XP`;
    elements.coins.textContent = String(state.coins);
    elements.energy.textContent = String(state.energy);
    elements.energyBar.value = state.energy;
    elements.streak.textContent = String(state.streak);
    elements.completed.textContent = String(state.completed);
  }

  function renderCurrentTask() {
    const active = state.currentTaskId !== null;
    const task = active ? game.getTask(state) : null;
    elements.currentEmpty.hidden = active;
    elements.currentActive.hidden = !active || !task;
    elements.currentStatus.textContent = active
      ? state.timerRunning ? 'Фокус' : state.timeLeft === 0 ? 'Готово' : 'Пауза'
      : 'Ожидание';

    if (!active || !task) {
      elements.toggleTimer.disabled = true;
      elements.giveUpButton.disabled = true;
      return;
    }

    elements.currentTitle.textContent = task.title;
    elements.currentMeta.textContent = `${task.tag} · ${task.duration} сек · +${game.getXpReward(state, task)} XP · +${task.coins} монет`;
    elements.timer.textContent = formatTime(state.timeLeft);
    elements.timerProgress.max = task.duration;
    elements.timerProgress.value = state.timeLeft;
    elements.toggleTimer.disabled = false;
    elements.giveUpButton.disabled = false;
    elements.toggleTimer.textContent = state.timerRunning
      ? 'Пауза'
      : state.timeLeft === 0
        ? 'Завершить'
        : 'Продолжить';
  }

  function renderTasks() {
    elements.taskList.innerHTML = state.tasks.map(task => {
      const cost = game.getEnergyCost(state, task);
      const active = state.currentTaskId === task.id;
      const disabled = state.currentTaskId !== null || state.energy < cost;
      return `
        <article class="task-card${active ? ' active' : ''}">
          <div class="task-card-top">
            <span class="tag">${task.tag}</span>
            <span class="duration">${task.duration} сек</span>
          </div>
          <h3>${task.title}</h3>
          <p class="muted">+${game.getXpReward(state, task)} XP · +${task.coins} монет · −${cost} энергии</p>
          <button class="button small${active ? ' secondary' : ''}" type="button" data-task-id="${task.id}" ${disabled ? 'disabled' : ''}>
            ${active ? 'В работе' : 'Выбрать'}
          </button>
        </article>`;
    }).join('');
  }

  function renderUpgrades() {
    elements.upgradeList.innerHTML = game.UPGRADE_TEMPLATES.map(upgrade => {
      const level = state.upgrades[upgrade.id];
      const maxed = level >= upgrade.maxLevel;
      const cost = game.getUpgradeCost(state, upgrade);
      const disabled = maxed || state.coins < cost;
      return `
        <article class="upgrade-card">
          <div class="upgrade-card-top">
            <h3>${upgrade.title}</h3>
            <span class="tag">${level}/${upgrade.maxLevel}</span>
          </div>
          <p class="muted">${upgrade.description}</p>
          <button class="button small ghost" type="button" data-upgrade-id="${upgrade.id}" ${disabled ? 'disabled' : ''}>
            ${maxed ? 'Максимум' : `Улучшить · ${cost} монет`}
          </button>
        </article>`;
    }).join('');
  }

  function renderLog() {
    elements.eventLog.innerHTML = logEntries.map(entry => `<li>${entry}</li>`).join('');
  }

  function render() {
    renderStats();
    renderCurrentTask();
    renderTasks();
    renderUpgrades();
    renderLog();
    elements.restButton.disabled = state.currentTaskId !== null || state.energy >= 100;
  }

  function completeIfFinished(wasRunning) {
    if (!wasRunning || state.timeLeft !== 0) {
      return false;
    }
    const result = game.completeTask(state);
    if (!result) {
      return false;
    }
    addLog(`Задание «${result.task.title}» завершено: +${result.xp} XP, +${result.coins} монет.`, true);
    if (result.levelUp) {
      addLog(`Достигнут уровень ${state.level}.`, true);
    }
    saveState();
    return true;
  }

  function updateTimer() {
    const wasRunning = state.timerRunning;
    game.tick(state);
    if (completeIfFinished(wasRunning)) {
      render();
      return;
    }
    renderStats();
    renderCurrentTask();
  }

  elements.taskList.addEventListener('click', event => {
    const button = event.target.closest('button[data-task-id]');
    if (!button) {
      return;
    }
    const taskId = Number(button.dataset.taskId);
    const task = game.getTask(state, taskId);
    if (!task) {
      return;
    }
    if (state.currentTaskId !== null) {
      addLog('Сначала завершите или прекратите текущее задание.', true);
      return;
    }
    if (game.startTask(state, taskId)) {
      addLog(`Таймер запущен: «${task.title}».`, true);
      saveState();
      render();
      return;
    }
    addLog('Не хватает энергии. Отдохните перед следующим заданием.', true);
  });

  elements.toggleTimer.addEventListener('click', () => {
    if (state.currentTaskId === null) {
      return;
    }
    if (state.timerRunning) {
      game.pauseTask(state);
      addLog('Таймер поставлен на паузу.');
      saveState();
      render();
      return;
    }
    if (state.timeLeft === 0) {
      completeIfFinished(true);
      render();
      return;
    }
    game.resumeTask(state);
    addLog('Фокус возвращён.');
    saveState();
    render();
  });

  elements.giveUpButton.addEventListener('click', () => {
    if (!game.giveUp(state)) {
      return;
    }
    addLog('Вы сбились с фокуса: серия сброшена, потеряно 15 энергии.', true);
    saveState();
    render();
  });

  elements.restButton.addEventListener('click', () => {
    if (!game.rest(state)) {
      addLog(state.currentTaskId !== null ? 'Нельзя отдыхать во время задания.' : 'Энергия уже полная.', true);
      return;
    }
    addLog(`Отдых восстановил энергию до ${state.energy}. Серия начинается заново.`, true);
    saveState();
    render();
  });

  elements.upgradeList.addEventListener('click', event => {
    const button = event.target.closest('button[data-upgrade-id]');
    if (!button) {
      return;
    }
    const upgradeId = button.dataset.upgradeId;
    const upgrade = game.UPGRADE_TEMPLATES.find(item => item.id === upgradeId);
    if (!upgrade) {
      return;
    }
    if (state.upgrades[upgradeId] >= upgrade.maxLevel) {
      addLog('Это улучшение уже максимальное.', true);
      return;
    }
    if (!game.buyUpgrade(state, upgradeId)) {
      addLog('Не хватает монет для улучшения.', true);
      return;
    }
    addLog(`Улучшение «${upgrade.title}» прокачано до уровня ${state.upgrades[upgradeId]}.`, true);
    saveState();
    render();
  });

  elements.resetButton.addEventListener('click', () => {
    if (!window.confirm('Начать новую игру? Текущий прогресс будет удалён.')) {
      return;
    }
    state = game.createInitialState();
    logEntries = ['Новая игра началась. Выберите первое задание.'];
    saveState();
    render();
  });

  render();
  updateTimer();
  setInterval(updateTimer, 250);
})();
