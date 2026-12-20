import assert from 'node:assert/strict';
import test from 'node:test';
import { CURATED_ENGLISH_MOVIES } from './movieCatalog';
import {
  calculateAnswerPoints,
  DEFAULT_QUIZ_STATS,
  evaluateQuizOutcome,
  generateClassicQuizQuestions,
  parseStoredQuizStats,
  updateQuizStats,
} from './quiz';

test('generateClassicQuizQuestions creates exact requested count with 4 unique options and valid answer index', () => {
  const fixedRng = () => 0.37;
  const questions = generateClassicQuizQuestions(CURATED_ENGLISH_MOVIES, 7, 'medium', fixedRng);
  assert.equal(questions.length, 7);

  for (const q of questions) {
    assert.equal(q.options.length, 4);
    assert.equal(new Set(q.options).size, 4, `Options must be unique for ${q.id}`);
    assert.ok(q.correctIndex >= 0 && q.correctIndex < 4);
    assert.ok(q.prompt.length > 10);
    assert.ok(q.explanation.length > 10);
  }
});

test('generateClassicQuizQuestions clamps requested count to catalog size', () => {
  const questions = generateClassicQuizQuestions(CURATED_ENGLISH_MOVIES, 999, 'hard', () => 0.5);
  assert.equal(questions.length, CURATED_ENGLISH_MOVIES.length);
});

test('calculateAnswerPoints returns zero for wrong answers and scales with difficulty, streak, and time', () => {
  assert.equal(
    calculateAnswerPoints({
      isCorrect: false,
      difficulty: 'hard',
      currentStreak: 4,
      timedMode: true,
      secondsLeft: 15,
      secondsPerQuestion: 15,
    }),
    0
  );

  const easyNoTimer = calculateAnswerPoints({
    isCorrect: true,
    difficulty: 'easy',
    currentStreak: 0,
    timedMode: false,
    secondsLeft: 0,
    secondsPerQuestion: 15,
  });
  assert.equal(easyNoTimer, 100);

  const hardStreakFast = calculateAnswerPoints({
    isCorrect: true,
    difficulty: 'hard',
    currentStreak: 3,
    timedMode: true,
    secondsLeft: 15,
    secondsPerQuestion: 15,
  });
  assert.equal(hardStreakFast, 150 + 60 + 40);
});

test('evaluateQuizOutcome assigns expected cinema rank titles and accuracy percentage', () => {
  const perfect = evaluateQuizOutcome({ score: 650, correctCount: 5, totalCount: 5, maxStreak: 5 });
  assert.equal(perfect.accuracy, 100);
  assert.equal(perfect.rankTitle, 'Oscar Legend');

  const mid = evaluateQuizOutcome({ score: 240, correctCount: 3, totalCount: 5, maxStreak: 2 });
  assert.equal(mid.accuracy, 60);
  assert.equal(mid.rankTitle, 'Reel Buff');

  const low = evaluateQuizOutcome({ score: 100, correctCount: 1, totalCount: 5, maxStreak: 1 });
  assert.equal(low.accuracy, 20);
  assert.equal(low.rankTitle, 'Popcorn Rookie');
});

test('updateQuizStats and parseStoredQuizStats safely track personal bests and handle corrupt storage', () => {
  assert.deepEqual(parseStoredQuizStats('not-json'), DEFAULT_QUIZ_STATS);
  assert.deepEqual(parseStoredQuizStats(null), DEFAULT_QUIZ_STATS);

  const first = evaluateQuizOutcome({ score: 420, correctCount: 4, totalCount: 5, maxStreak: 3 });
  const stats1 = updateQuizStats(DEFAULT_QUIZ_STATS, first);
  assert.equal(stats1.gamesPlayed, 1);
  assert.equal(stats1.bestScore, 420);
  assert.equal(stats1.bestStreak, 3);

  const second = evaluateQuizOutcome({ score: 280, correctCount: 2, totalCount: 5, maxStreak: 2 });
  const stats2 = updateQuizStats(stats1, second);
  assert.equal(stats2.gamesPlayed, 2);
  assert.equal(stats2.totalQuestions, 10);
  assert.equal(stats2.totalCorrect, 6);
  assert.equal(stats2.bestScore, 420);
  assert.equal(stats2.bestStreak, 3);
});
