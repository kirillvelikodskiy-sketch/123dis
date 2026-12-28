const test = require('node:test');
const assert = require('node:assert/strict');
const pvp = require('../pvp.js');

function runningState() {
  const state = pvp.createInitialState();
  pvp.setPlayerNames(state, ['Аня', 'Бори']);
  pvp.setTaskCount(state, 3);
  assert.equal(pvp.startMatch(state, 1000, () => 0), true);
  return state;
}

test('initial state is a setup screen', () => {
  const state = pvp.createInitialState();
  assert.equal(state.phase, 'setup');
  assert.deepEqual(state.playerNames, ['Игрок 1', 'Игрок 2']);
  assert.equal(state.taskCount, 3);
});

test('match starts with shared tasks and two players', () => {
  const state = runningState();
  assert.equal(state.phase, 'running');
  assert.equal(state.startedAt, 1000);
  assert.equal(state.tasks.length, 3);
  assert.deepEqual(state.players.map(player => player.name), ['Аня', 'Бори']);
  assert.equal(state.players[0].currentStep, 0);
  assert.equal(state.players[1].currentStep, 0);
});

test('a running match cannot be started twice', () => {
  const state = runningState();
  assert.equal(pvp.startMatch(state, 2000, () => 0), false);
  assert.equal(state.startedAt, 1000);
});

test('completing a step advances only that player', () => {
  const state = runningState();
  const result = pvp.completeStep(state, 0, 2500);

  assert.equal(result.finished, false);
  assert.equal(result.elapsed, 1.5);
  assert.equal(state.players[0].currentStep, 1);
  assert.equal(state.players[1].currentStep, 0);
  assert.equal(pvp.getCurrentTask(state, 0).id, 2);
  assert.equal(pvp.getCurrentTask(state, 1).id, 1);
});

test('penalties increase elapsed time and finish time', () => {
  const state = runningState();
  assert.equal(pvp.addPenalty(state, 1, 5), true);
  assert.equal(pvp.getElapsed(state, 1, 3000), 7);

  state.tasks = [state.tasks[0]];
  const result = pvp.completeStep(state, 1, 4000);
  assert.equal(result.elapsed, 8);
  assert.equal(state.players[1].finishTime, 8);
});

test('final step finishes the match and locks further actions', () => {
  const state = runningState();
  state.tasks = [state.tasks[0]];
  const result = pvp.completeStep(state, 0, 2000);

  assert.equal(result.finished, true);
  assert.equal(result.winner, 0);
  assert.equal(state.phase, 'finished');
  assert.equal(state.winner, 0);
  assert.equal(state.players[0].finished, true);
  assert.equal(pvp.getCurrentTask(state, 0), null);
  assert.equal(pvp.completeStep(state, 0, 3000), null);
  assert.equal(pvp.addPenalty(state, 0, 5), false);
  assert.equal(pvp.getElapsed(state, 0, 9000), 1);
});

test('second player can win the race', () => {
  const state = runningState();
  state.tasks = [state.tasks[0]];
  const result = pvp.completeStep(state, 1, 3500);

  assert.equal(result.winner, 1);
  assert.equal(state.winner, 1);
  assert.equal(state.players[1].finishTime, 2.5);
});

test('reset returns to setup and preserves settings', () => {
  const state = runningState();
  state.tasks = [state.tasks[0]];
  pvp.completeStep(state, 0, 2000);
  pvp.resetMatch(state);

  assert.equal(state.phase, 'setup');
  assert.deepEqual(state.playerNames, ['Аня', 'Бори']);
  assert.equal(state.taskCount, 3);
  assert.deepEqual(state.tasks, []);
  assert.deepEqual(state.players, []);
  assert.equal(state.winner, null);
});

test('task selection has no duplicates and respects limits', () => {
  const tasks = pvp.selectTasks(99, () => 0);
  assert.equal(tasks.length, pvp.TASK_TEMPLATES.length);
  assert.equal(new Set(tasks.map(task => task.key)).size, tasks.length);
  assert.equal(pvp.selectTasks(0, () => 0).length, 1);
});

test('names are trimmed and empty names use defaults', () => {
  const state = pvp.createInitialState();
  assert.equal(pvp.setPlayerNames(state, ['  Аня  ', '   ']), true);
  assert.deepEqual(state.playerNames, ['Аня', 'Игрок 2']);
  assert.equal(pvp.setPlayerNames(state, ['только один']), false);
});
