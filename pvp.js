(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    root.DisciplinePvp = api;
  }
})(typeof self !== 'undefined' ? self : this, function () {
  const TASK_TEMPLATES = [
    { key: 'squats', title: 'Сделать 20 приседаний', tag: 'Тело' },
    { key: 'read', title: 'Прочитать 10 страниц', tag: 'Учёба' },
    { key: 'clean', title: 'Пропылесосить комнату', tag: 'Дом' },
    { key: 'code', title: 'Решить одну задачу', tag: 'Фокус' },
    { key: 'walk', title: 'Прогуляться без телефона', tag: 'Здоровье' },
    { key: 'plan', title: 'Спланировать завтрашний день', tag: 'План' }
  ];

  const DEFAULT_NAMES = ['Игрок 1', 'Игрок 2'];
  const MAX_TASK_COUNT = TASK_TEMPLATES.length;

  function createInitialState() {
    return {
      version: 1,
      phase: 'setup',
      playerNames: [...DEFAULT_NAMES],
      taskCount: 3,
      tasks: [],
      players: [],
      startedAt: null,
      winner: null
    };
  }

  function selectTasks(count, random = Math.random) {
    const requested = Number(count);
    const amount = Number.isFinite(requested)
      ? Math.max(1, Math.min(MAX_TASK_COUNT, Math.floor(requested)))
      : 1;
    const pool = [...TASK_TEMPLATES];
    const tasks = [];

    while (tasks.length < amount && pool.length > 0) {
      const index = Math.min(pool.length - 1, Math.floor(random() * pool.length));
      const [template] = pool.splice(index, 1);
      tasks.push({ ...template, id: tasks.length + 1 });
    }

    return tasks;
  }

  function setPlayerNames(state, names) {
    if (!Array.isArray(names) || names.length !== 2) {
      return false;
    }
    state.playerNames = names.map((name, index) => {
      const cleaned = String(name).trim();
      return cleaned || DEFAULT_NAMES[index];
    });
    return true;
  }

  function setTaskCount(state, count) {
    const parsed = Number(count);
    if (!Number.isFinite(parsed)) {
      return false;
    }
    state.taskCount = Math.max(1, Math.min(MAX_TASK_COUNT, Math.floor(parsed)));
    return true;
  }

  function startMatch(state, now = Date.now(), random = Math.random) {
    if (state.phase === 'running') {
      return false;
    }
    state.tasks = selectTasks(state.taskCount, random);
    state.players = state.playerNames.map((name, index) => ({
      name,
      currentStep: 0,
      penalty: 0,
      finished: false,
      finishTime: null,
      index
    }));
    state.startedAt = now;
    state.winner = null;
    state.phase = 'running';
    return true;
  }

  function getPlayer(state, playerIndex) {
    return state.players[playerIndex] || null;
  }

  function getCurrentTask(state, playerIndex) {
    const player = getPlayer(state, playerIndex);
    if (!player || player.finished) {
      return null;
    }
    return state.tasks[player.currentStep] || null;
  }

  function getElapsed(state, playerIndex, now = Date.now()) {
    const player = getPlayer(state, playerIndex);
    if (!player) {
      return 0;
    }
    if (player.finished && player.finishTime !== null) {
      return player.finishTime;
    }
    if (state.phase !== 'running' || state.startedAt === null) {
      return player.penalty;
    }
    const elapsed = Math.max(0, (now - state.startedAt) / 1000) + player.penalty;
    return Math.round(elapsed * 1000) / 1000;
  }

  function addPenalty(state, playerIndex, seconds = 5) {
    const player = getPlayer(state, playerIndex);
    if (!player || state.phase !== 'running' || player.finished || seconds <= 0) {
      return false;
    }
    player.penalty = Math.round((player.penalty + seconds) * 1000) / 1000;
    return true;
  }

  function completeStep(state, playerIndex, now = Date.now()) {
    const player = getPlayer(state, playerIndex);
    if (!player || state.phase !== 'running' || player.finished) {
      return null;
    }
    const task = getCurrentTask(state, playerIndex);
    if (!task) {
      return null;
    }
    const elapsed = getElapsed(state, playerIndex, now);
    player.currentStep += 1;

    if (player.currentStep >= state.tasks.length) {
      player.finished = true;
      player.finishTime = elapsed;
      state.phase = 'finished';
      state.winner = playerIndex;
      return { playerIndex, task, elapsed, finished: true, winner: playerIndex };
    }

    return { playerIndex, task, elapsed, finished: false, winner: null };
  }

  function resetMatch(state) {
    state.phase = 'setup';
    state.tasks = [];
    state.players = [];
    state.startedAt = null;
    state.winner = null;
    return state;
  }

  return {
    TASK_TEMPLATES,
    createInitialState,
    selectTasks,
    setPlayerNames,
    setTaskCount,
    startMatch,
    getPlayer,
    getCurrentTask,
    getElapsed,
    addPenalty,
    completeStep,
    resetMatch
  };
});
