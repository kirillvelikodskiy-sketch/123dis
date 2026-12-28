const test = require('node:test');
const assert = require('node:assert/strict');
const game = require('../game.js');

function stateWithTask(overrides = {}) {
  const state = game.createInitialState();
  state.tasks = [{ ...game.TASK_TEMPLATES[0], id: 1, duration: 10 }];
  state.nextTaskId = 2;
  Object.assign(state, overrides);
  return state;
}

function finishTask(state, now = 1000) {
  const task = game.getTask(state, 1);
  assert.ok(task);
  assert.equal(game.startTask(state, task.id, now), true);
  game.tick(state, now + task.duration * 1000);
  return game.completeTask(state);
}

test('initial state has three tasks and full energy', () => {
  const state = game.createInitialState();
  assert.equal(state.tasks.length, 3);
  assert.equal(state.energy, 100);
  assert.equal(state.level, 1);
  assert.equal(state.currentTaskId, null);
});

test('starting a task deducts energy and blocks concurrent tasks', () => {
  const state = stateWithTask();
  state.tasks.push({ ...game.TASK_TEMPLATES[1], id: 2 });
  const task = game.getTask(state, 1);
  const cost = game.getEnergyCost(state, task);

  assert.equal(game.startTask(state, 1, 1000), true);
  assert.equal(state.energy, 100 - cost);
  assert.equal(state.currentTaskId, 1);
  assert.equal(state.endsAt, 11000);
  assert.equal(game.startTask(state, 2, 1001), false);
  assert.equal(state.currentTaskId, 1);
});

test('timer supports tick, pause, resume and completion time', () => {
  const state = stateWithTask();
  game.startTask(state, 1, 1000);

  assert.equal(game.tick(state, 4000), 7);
  assert.equal(game.pauseTask(state, 4000), true);
  assert.equal(state.timerRunning, false);
  assert.equal(state.endsAt, null);
  assert.equal(game.resumeTask(state, 5000), true);
  assert.equal(state.endsAt, 12000);
  assert.equal(game.tick(state, 11999), 1);
  assert.equal(game.tick(state, 12000), 0);
  assert.equal(state.timerRunning, false);
});

test('completed task awards resources and refills the queue', () => {
  const state = stateWithTask();
  const task = game.getTask(state, 1);
  const cost = game.getEnergyCost(state, task);
  const result = finishTask(state);

  assert.equal(result.xp, task.xp);
  assert.equal(result.coins, task.coins);
  assert.equal(result.levelUp, false);
  assert.equal(state.xp, task.xp);
  assert.equal(state.coins, task.coins);
  assert.equal(state.energy, 100 - cost + 5);
  assert.equal(state.streak, 1);
  assert.equal(state.completed, 1);
  assert.equal(state.tasks.length, 3);
  assert.equal(state.currentTaskId, null);
});

test('task cannot be completed before the timer ends', () => {
  const state = stateWithTask();
  game.startTask(state, 1, 1000);

  assert.equal(game.completeTask(state), null);
  assert.equal(state.currentTaskId, 1);
  assert.equal(state.completed, 0);
});

test('experience can raise the player level', () => {
  const state = stateWithTask({ xp: 90 });
  const result = finishTask(state);

  assert.equal(state.xp, 120);
  assert.equal(state.level, 2);
  assert.equal(result.levelUp, true);
});

test('giving up resets streak and penalizes energy', () => {
  const state = stateWithTask({ streak: 4 });
  game.startTask(state, 1, 1000);
  const energyAfterStart = state.energy;

  assert.equal(game.giveUp(state), true);
  assert.equal(state.energy, energyAfterStart - 15);
  assert.equal(state.streak, 0);
  assert.equal(state.currentTaskId, null);
  assert.ok(game.getTask(state, 1));
});

test('rest restores energy but resets streak', () => {
  const state = stateWithTask({ energy: 40, streak: 3 });

  assert.equal(game.rest(state), true);
  assert.equal(state.energy, 75);
  assert.equal(state.streak, 0);
  state.energy = 100;
  assert.equal(game.rest(state), false);

  const activeState = stateWithTask();
  game.startTask(activeState, 1, 1000);
  assert.equal(game.rest(activeState), false);
});

test('upgrades modify energy cost, experience and rest', () => {
  const state = stateWithTask({ coins: 200 });
  const task = game.getTask(state, 1);
  const baseCost = game.getEnergyCost(state, task);

  assert.equal(game.buyUpgrade(state, 'focus'), true);
  assert.equal(state.coins, 150);
  assert.equal(game.getEnergyCost(state, task), baseCost - 2);
  assert.equal(game.buyUpgrade(state, 'motivation'), true);
  assert.equal(state.coins, 90);
  assert.equal(game.getXpReward(state, task), Math.round(task.xp * 1.1));
  assert.equal(game.buyUpgrade(state, 'recovery'), true);
  assert.equal(state.coins, 50);
  state.energy = 40;
  assert.equal(game.rest(state), true);
  assert.equal(state.energy, 85);
});

test('upgrades enforce coin cost and maximum level', () => {
  const state = stateWithTask({ coins: 10000 });

  assert.equal(game.buyUpgrade(state, 'focus'), true);
  assert.equal(game.buyUpgrade(state, 'focus'), true);
  assert.equal(game.buyUpgrade(state, 'focus'), true);
  assert.equal(state.upgrades.focus, 3);
  assert.equal(game.buyUpgrade(state, 'focus'), false);

  const poorState = stateWithTask({ coins: 0 });
  assert.equal(game.buyUpgrade(poorState, 'focus'), false);
  assert.equal(poorState.upgrades.focus, 0);
});
