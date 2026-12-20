import type { MovieRecord } from './types';

export type QuizDifficulty = 'easy' | 'medium' | 'hard';
export type QuizMode = 'classic' | 'ai';

export interface QuizQuestion {
  id: string;
  prompt: string;
  options: [string, string, string, string];
  correctIndex: number;
  explanation: string;
  category: string;
  difficulty: QuizDifficulty;
  /** Optional movie reference for displaying a poster/follow-up (only safe when title is not the answer). */
  movieTitle?: string;
  posterUrl?: string | null;
  hidePosterUntilAnswered?: boolean;
}

export interface QuizStats {
  gamesPlayed: number;
  totalQuestions: number;
  totalCorrect: number;
  bestScore: number;
  bestStreak: number;
}

export interface QuizOutcome {
  score: number;
  correctCount: number;
  totalCount: number;
  accuracy: number;
  maxStreak: number;
  rankTitle: string;
  rankSummary: string;
}

export const QUIZ_PRESET_TOPICS = [
  'English Sci-Fi Classics',
  'Christopher Nolan Films',
  'Oscar Best Picture Winners',
  '90s Thrillers & Mysteries',
  'Marvel Cinematic Universe',
  'Horror & Suspense Icons',
] as const;

export const DEFAULT_QUIZ_STATS: QuizStats = {
  gamesPlayed: 0,
  totalQuestions: 0,
  totalCorrect: 0,
  bestScore: 0,
  bestStreak: 0,
};

export function shuffleArray<T>(items: T[], rng: () => number = Math.random): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function buildOptions(
  correct: string,
  distractors: string[],
  rng: () => number = Math.random
): { options: [string, string, string, string]; correctIndex: number } {
  const uniqueDistractors = Array.from(
    new Set(distractors.map((d) => d.trim()).filter((d) => d && d.toLowerCase() !== correct.toLowerCase()))
  );
  const picked = shuffleArray(uniqueDistractors, rng).slice(0, 3);
  const combined = shuffleArray([correct, ...picked], rng);
  while (combined.length < 4) {
    combined.push(`Option ${combined.length + 1}`);
  }
  const tuple = [combined[0], combined[1], combined[2], combined[3]] as [string, string, string, string];
  return {
    options: tuple,
    correctIndex: tuple.indexOf(correct),
  };
}

export function generateClassicQuizQuestions(
  catalog: MovieRecord[],
  count: number = 5,
  difficulty: QuizDifficulty = 'medium',
  rng: () => number = Math.random
): QuizQuestion[] {
  const safeCount = Math.max(1, Math.min(count, catalog.length));
  const pool = shuffleArray(catalog, rng);
  const allDirectors = Array.from(new Set(catalog.map((m) => m.director)));
  const allTitles = catalog.map((m) => m.title);
  const allYears = Array.from(new Set(catalog.map((m) => String(m.year))));
  const allLeadActors = Array.from(new Set(catalog.flatMap((m) => m.cast.slice(0, 2))));

  const templates: Array<'director' | 'year' | 'tagline' | 'actor' | 'plot'> =
    difficulty === 'easy'
      ? ['director', 'actor', 'tagline', 'plot']
      : difficulty === 'hard'
      ? ['year', 'tagline', 'director', 'actor', 'plot']
      : ['director', 'year', 'tagline', 'actor', 'plot'];

  const questions: QuizQuestion[] = [];

  for (let i = 0; i < safeCount; i++) {
    const movie = pool[i % pool.length];
    const kind = templates[(i + Math.floor(rng() * templates.length)) % templates.length];

    if (kind === 'director' && allDirectors.length >= 4) {
      const { options, correctIndex } = buildOptions(movie.director, allDirectors, rng);
      questions.push({
        id: `classic-dir-${movie.id}-${i}`,
        prompt: `Who directed ${movie.title} (${movie.year})?`,
        options,
        correctIndex,
        explanation: `${movie.title} (${movie.year}) was directed by ${movie.director} and stars ${movie.cast.slice(0, 2).join(' and ')}.`,
        category: 'Director',
        difficulty,
        movieTitle: movie.title,
        posterUrl: movie.posterUrl,
        hidePosterUntilAnswered: false,
      });
      continue;
    }

    if (kind === 'year' && allYears.length >= 4) {
      const nearbyYears = Array.from(
        new Set([
          String(movie.year - 2),
          String(movie.year - 1),
          String(movie.year + 1),
          String(movie.year + 2),
          String(movie.year - 3),
          String(movie.year + 3),
          ...allYears,
        ])
      ).filter((y) => Number(y) <= 2026);
      const { options, correctIndex } = buildOptions(String(movie.year), nearbyYears.slice(0, 6), rng);
      questions.push({
        id: `classic-year-${movie.id}-${i}`,
        prompt: `In which year was ${movie.title} originally released?`,
        options,
        correctIndex,
        explanation: `${movie.title} hit theaters on ${movie.releaseDate} (${movie.year}), running ${movie.runtimeMinutes} minutes.`,
        category: 'Release Year',
        difficulty,
        movieTitle: movie.title,
        posterUrl: movie.posterUrl,
        hidePosterUntilAnswered: false,
      });
      continue;
    }

    if (kind === 'actor' && movie.cast.length > 0 && allLeadActors.length >= 4) {
      const correctActor = movie.cast[0];
      const distractors = allLeadActors.filter((actor) => !movie.cast.includes(actor));
      const { options, correctIndex } = buildOptions(correctActor, distractors, rng);
      questions.push({
        id: `classic-actor-${movie.id}-${i}`,
        prompt: `Which star leads the cast of ${movie.title} (${movie.year})?`,
        options,
        correctIndex,
        explanation: `${correctActor} headlines ${movie.title} alongside ${movie.cast.slice(1, 3).join(' and ')}.`,
        category: 'Cast',
        difficulty,
        movieTitle: movie.title,
        posterUrl: movie.posterUrl,
        hidePosterUntilAnswered: false,
      });
      continue;
    }

    if (kind === 'tagline' && allTitles.length >= 4) {
      const { options, correctIndex } = buildOptions(movie.title, allTitles, rng);
      questions.push({
        id: `classic-tag-${movie.id}-${i}`,
        prompt: `Which movie uses the tagline: “${movie.tagline}”?`,
        options,
        correctIndex,
        explanation: `That tagline belongs to ${movie.title} (${movie.year}), directed by ${movie.director}.`,
        category: 'Tagline',
        difficulty,
        movieTitle: movie.title,
        posterUrl: movie.posterUrl,
        hidePosterUntilAnswered: true,
      });
      continue;
    }

    // Plot clue question
    const maskedOverview = movie.overview.replace(new RegExp(movie.title, 'gi'), 'this film');
    const { options, correctIndex } = buildOptions(movie.title, allTitles, rng);
    questions.push({
      id: `classic-plot-${movie.id}-${i}`,
      prompt: `Guess the movie from this plot clue: ${maskedOverview}`,
      options,
      correctIndex,
      explanation: `That's the premise of ${movie.title} (${movie.year}) by ${movie.director}.`,
      category: 'Plot Clue',
      difficulty,
      movieTitle: movie.title,
      posterUrl: movie.posterUrl,
      hidePosterUntilAnswered: true,
    });
  }

  return questions;
}

export function calculateAnswerPoints(params: {
  isCorrect: boolean;
  difficulty: QuizDifficulty;
  currentStreak: number;
  timedMode: boolean;
  secondsLeft: number;
  secondsPerQuestion: number;
}): number {
  if (!params.isCorrect) return 0;
  const base = params.difficulty === 'hard' ? 150 : params.difficulty === 'medium' ? 120 : 100;
  const streakBonus = Math.min(params.currentStreak, 5) * 20;
  const timeBonus =
    params.timedMode && params.secondsPerQuestion > 0
      ? Math.round((Math.max(0, params.secondsLeft) / params.secondsPerQuestion) * 40)
      : 0;
  return base + streakBonus + timeBonus;
}

export function evaluateQuizOutcome(params: {
  score: number;
  correctCount: number;
  totalCount: number;
  maxStreak: number;
}): QuizOutcome {
  const safeTotal = Math.max(1, params.totalCount);
  const accuracy = Math.round((params.correctCount / safeTotal) * 100);

  let rankTitle = 'Popcorn Rookie';
  let rankSummary = 'Warm up the projector—another round will boost your score fast.';
  if (accuracy === 100) {
    rankTitle = 'Oscar Legend';
    rankSummary = 'Flawless run! Pure cinema mastery from opening frame to credits.';
  } else if (accuracy >= 80) {
    rankTitle = "Director's Cut";
    rankSummary = 'Sharp instincts—you clearly know your English cinema cold.';
  } else if (accuracy >= 60) {
    rankTitle = 'Reel Buff';
    rankSummary = 'Solid showing! A few tricky cuts away from top billing.';
  } else if (accuracy >= 40) {
    rankTitle = 'Opening Night';
    rankSummary = 'Good start—keep spinning reels to sharpen your trivia streak.';
  }

  return {
    score: params.score,
    correctCount: params.correctCount,
    totalCount: params.totalCount,
    accuracy,
    maxStreak: params.maxStreak,
    rankTitle,
    rankSummary,
  };
}

export function updateQuizStats(prev: QuizStats, outcome: QuizOutcome): QuizStats {
  return {
    gamesPlayed: prev.gamesPlayed + 1,
    totalQuestions: prev.totalQuestions + outcome.totalCount,
    totalCorrect: prev.totalCorrect + outcome.correctCount,
    bestScore: Math.max(prev.bestScore, outcome.score),
    bestStreak: Math.max(prev.bestStreak, outcome.maxStreak),
  };
}

export function parseStoredQuizStats(raw: string | null): QuizStats {
  if (!raw) return DEFAULT_QUIZ_STATS;
  try {
    const parsed = JSON.parse(raw) as Partial<QuizStats>;
    return {
      gamesPlayed: typeof parsed.gamesPlayed === 'number' && parsed.gamesPlayed >= 0 ? parsed.gamesPlayed : 0,
      totalQuestions: typeof parsed.totalQuestions === 'number' && parsed.totalQuestions >= 0 ? parsed.totalQuestions : 0,
      totalCorrect: typeof parsed.totalCorrect === 'number' && parsed.totalCorrect >= 0 ? parsed.totalCorrect : 0,
      bestScore: typeof parsed.bestScore === 'number' && parsed.bestScore >= 0 ? parsed.bestScore : 0,
      bestStreak: typeof parsed.bestStreak === 'number' && parsed.bestStreak >= 0 ? parsed.bestStreak : 0,
    };
  } catch {
    return DEFAULT_QUIZ_STATS;
  }
}
