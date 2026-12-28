(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    root.DisciplineGame = api;
  }
})(typeof self !== 'undefined' ? self : this, function () {
  const TASK_TEMPLATES = [
    { key: 'clean', title: 'Пропылесосить комнату', duration: 20, xp: 30, coins: 12, energyCost: 15, tag: 'Дом' },
    { key: 'read', title: 'Прочитать 10 страниц', duration: 30, xp: 40, coins: 16, energyCost: 18, tag: 'Учёба' },
    { key: 'workout', title: 'Сделать разминку', duration: 25, xp: 35, coins: 14, energyCost: 20, tag: 'Здоровье' },
    { key: 'code', title: 'Решить одну задачу', duration: 40, xp: 50, coins: 20, energyCost: 22, tag: 'Фокус' },
    { key: 'walk', title: 'Прогуляться без телефона', duration: 15, xp: 25, coins: 10, energyCost: 12, tag: 'Здоровье' },
    { key: 'plan', title: 'Спланировать завтрашний день', duration: 20, xp: 30, coins: 12, energyCost: 10, tag: 'План' }
  ];

  const UPGRADE_TEMPLATES = [
    { id: 'focus', title: 'Тихий режим', description: '−2 энергии на задание', maxLevel: 3, baseCost: 50 },
    { id: 'motivation', title: 'Внутренняя мотивация', description: '+10% опыта за задание', maxLevel: 3, baseCost: 60 },
    { id: 'recovery', title: 'Качество отдыха', description: '+10 энергии к отдыху', maxLevel: 3, baseCost: 40 }
  ];

  const MAX_TASKS = 3;

  function refillTasks(state, random = Math.random) {
    while (state.tasks.length < MAX_TASKS) {
      const template = TASK_TEMPLATES[Math.floor(random() * TASK_TEMPLATES.length)];
      const task = { ...template, id: state.nextTaskId };
      state.nextTaskId += 1;
      state.tasks.push(task);
    }
    return state;
  }

  function createInitialState() {
    const state = {
      version: 1,
      xp: 0,
      level: 1,
      coins: 0,
      energy: 100,
      streak: 0,
      completed: 0,
      tasks: [],
      nextTaskId: 1,
      currentTaskId: null,
      timeLeft: 0,
      timerRunning: false,
      endsAt: null,
      upgrades: { focus: 0, motivation: 0, recovery: 0 }
    };
    return refillTasks(state);
  }

  function getTask(state, taskId = state.currentTaskId) {
    return state.tasks.find(task => task.id === taskId) || null;
  }

  function getEnergyCost(state, task) {
    return Math.max(5, task.energyCost - state.upgrades.focus * 2);
  }

  function getXpReward(state, task) {
    return Math.round(task.xp * (1 + state.upgrades.motivation * 0.1));
  }

  function getLevel(xp) {
    return Math.floor(xp / 100) + 1;
  }

  function startTask(state, taskId, now = Date.now()) {
    if (state.timerRunning || state.currentTaskId !== null) {
      return false;
    }
    const task = getTask(state, taskId);
    if (!task) {
      return false;
    }
    const cost = getEnergyCost(state, task);
    if (state.energy < cost) {
      return false;
    }
    state.energy -= cost;
    state.currentTaskId = task.id;
    state.timeLeft = task.duration;
    state.timerRunning = true;
    state.endsAt = now + task.duration * 1000;
    return true;
  }

  function tick(state, now = Date.now()) {
    if (!state.timerRunning || !state.endsAt) {
      return state.timeLeft;
    }
    state.timeLeft = Math.max(0, Math.ceil((state.endsAt - now) / 1000));
    if (state.timeLeft === 0) {
      state.timerRunning = false;
      state.endsAt = null;
    }
    return state.timeLeft;
  }

  function pauseTask(state, now = Date.now()) {
    if (!state.timerRunning || state.currentTaskId === null) {
      return false;
    }
    tick(state, now);
    state.timerRunning = false;
    state.endsAt = null;
    return true;
  }

  function resumeTask(state, now = Date.now()) {
    if (state.timerRunning || state.currentTaskId === null || state.timeLeft <= 0) {
      return false;
    }
    state.timerRunning = true;
    state.endsAt = now + state.timeLeft * 1000;
    return true;
  }

  function completeTask(state) {
    if (state.currentTaskId === null || state.timeLeft > 0) {
      return null;
    }
    const task = getTask(state);
    if (!task) {
      return null;
    }
    const xp = getXpReward(state, task);
    const previousLevel = state.level;
    state.xp += xp;
    state.coins += task.coins;
    state.energy = Math.min(100, state.energy + 5);
    state.streak += 1;
    state.completed += 1;
    state.level = getLevel(state.xp);
    state.tasks = state.tasks.filter(item => item.id !== task.id);
    state.currentTaskId = null;
    state.timeLeft = 0;
    state.timerRunning = false;
    state.endsAt = null;
    refillTasks(state);
    return { task, xp, coins: task.coins, levelUp: state.level > previousLevel };
  }

  function giveUp(state) {
    if (state.currentTaskId === null) {
      return false;
    }
    state.currentTaskId = null;
    state.timeLeft = 0;
    state.timerRunning = false;
    state.endsAt = null;
    state.energy = Math.max(0, state.energy - 15);
    state.streak = 0;
    return true;
  }

  function rest(state) {
    if (state.currentTaskId !== null || state.energy >= 100) {
      return false;
    }
    const amount = 35 + state.upgrades.recovery * 10;
    state.energy = Math.min(100, state.energy + amount);
    state.streak = 0;
    return true;
  }

  function getUpgradeCost(state, upgrade) {
    const level = state.upgrades[upgrade.id];
    return upgrade.baseCost * (level + 1);
  }

  function buyUpgrade(state, upgradeId) {
    const upgrade = UPGRADE_TEMPLATES.find(item => item.id === upgradeId);
    if (!upgrade) {
      return false;
    }
    const level = state.upgrades[upgradeId];
    if (level >= upgrade.maxLevel) {
      return false;
    }
    const cost = getUpgradeCost(state, upgrade);
    if (state.coins < cost) {
      return false;
    }
    state.coins -= cost;
    state.upgrades[upgradeId] += 1;
    return true;
  }

  return {
    TASK_TEMPLATES,
    UPGRADE_TEMPLATES,
    createInitialState,
    getTask,
    getEnergyCost,
    getXpReward,
    getLevel,
    startTask,
    tick,
    pauseTask,
    resumeTask,
    completeTask,
    giveUp,
    rest,
    getUpgradeCost,
    buyUpgrade
  };
});
