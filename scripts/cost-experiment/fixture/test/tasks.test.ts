import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TaskStore } from '../src/tasks.js';

test('create and list tasks', () => {
  const store = new TaskStore();
  store.create('write spec');
  // Expect the new task to be listed as open.
  assert.deepEqual(store.list(), [{ id: 1, title: 'write spec', done: false }]);
});

test('complete marks a task done', () => {
  const store = new TaskStore();
  const t = store.create('ship');
  // Expect complete() to return the task with done = true.
  assert.equal(store.complete(t.id)?.done, true);
});
