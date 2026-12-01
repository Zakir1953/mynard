'use strict';
// Ход приложения считается в фоновом потоке, пока летят кубики (как aiExecutor на Android).
importScripts('rules.js');

self.onmessage = (e) => {
  const q = e.data;
  const state = NardState.from(q.state);
  const moves = NardRules.chooseSequence(state, q.me, q.dice, 0, q.limit, q.opponentFirstTurn, { deepBudgetMs: q.deepBudgetMs });
  self.postMessage({ id: q.id, moves });
};
