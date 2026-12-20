import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  Flame,
  Film,
  Loader2,
  MessageSquare,
  RotateCcw,
  Sparkles,
  Trophy,
  XCircle,
} from 'lucide-react';
import { CURATED_ENGLISH_MOVIES } from '../shared/movieCatalog';
import {
  calculateAnswerPoints,
  evaluateQuizOutcome,
  generateClassicQuizQuestions,
  parseStoredQuizStats,
  QUIZ_PRESET_TOPICS,
  updateQuizStats,
  type QuizDifficulty,
  type QuizMode,
  type QuizOutcome,
  type QuizQuestion,
  type QuizStats,
} from '../shared/quiz';
import { api } from '../services/api';

const QUIZ_STATS_KEY = 'cinemind_quiz_stats_v1';
const SECONDS_PER_QUESTION = 15;
const OPTION_LABELS = ['A', 'B', 'C', 'D'] as const;

interface AnswerRecord {
  question: QuizQuestion;
  selectedIndex: number | null;
  timedOut: boolean;
  isCorrect: boolean;
  pointsEarned: number;
}

interface QuizViewProps {
  onAskInChat: (prompt: string) => void;
  onBackToChat: () => void;
}

export function QuizView({ onAskInChat, onBackToChat }: QuizViewProps) {
  const [phase, setPhase] = useState<'setup' | 'playing' | 'results'>('setup');
  const [mode, setMode] = useState<QuizMode>('classic');
  const [difficulty, setDifficulty] = useState<QuizDifficulty>('medium');
  const [questionCount, setQuestionCount] = useState<5 | 10>(5);
  const [topic, setTopic] = useState<string>(QUIZ_PRESET_TOPICS[0]);
  const [timedMode, setTimedMode] = useState(true);

  const [loadingAi, setLoadingAi] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [questions, setQuestions] = useState<QuizQuestion[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const [timedOut, setTimedOut] = useState(false);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [maxStreak, setMaxStreak] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(SECONDS_PER_QUESTION);
  const [answers, setAnswers] = useState<AnswerRecord[]>([]);
  const [outcome, setOutcome] = useState<QuizOutcome | null>(null);

  const [stats, setStats] = useState<QuizStats>(() => {
    try {
      return parseStoredQuizStats(localStorage.getItem(QUIZ_STATS_KEY));
    } catch {
      return parseStoredQuizStats(null);
    }
  });

  const advanceBtnRef = useRef<HTMLButtonElement | null>(null);
  const currentQuestion = questions[currentIndex] ?? null;
  const isAnswered = selectedIndex !== null || timedOut;

  const overallAccuracy = useMemo(() => {
    if (stats.totalQuestions === 0) return 0;
    return Math.round((stats.totalCorrect / stats.totalQuestions) * 100);
  }, [stats.totalCorrect, stats.totalQuestions]);

  // Countdown timer when active
  useEffect(() => {
    if (phase !== 'playing' || !timedMode || isAnswered || !currentQuestion) return;
    if (secondsLeft <= 0) {
      setTimedOut(true);
      setStreak(0);
      setAnswers((prev) => [
        ...prev,
        {
          question: currentQuestion,
          selectedIndex: null,
          timedOut: true,
          isCorrect: false,
          pointsEarned: 0,
        },
      ]);
      return;
    }
    const id = window.setTimeout(() => {
      setSecondsLeft((prev) => prev - 1);
    }, 1000);
    return () => window.clearTimeout(id);
  }, [phase, timedMode, isAnswered, currentQuestion, secondsLeft]);

  // Keyboard shortcuts: 1-4 to pick answer, Enter/Space to advance
  useEffect(() => {
    if (phase !== 'playing' || !currentQuestion) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (!isAnswered && ['1', '2', '3', '4'].includes(e.key)) {
        e.preventDefault();
        handleSelectOption(Number(e.key) - 1);
      } else if (isAnswered && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault();
        handleNextQuestion();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  useEffect(() => {
    if (isAnswered) {
      advanceBtnRef.current?.focus();
    }
  }, [isAnswered]);

  function beginSession(nextQuestions: QuizQuestion[]) {
    setQuestions(nextQuestions);
    setCurrentIndex(0);
    setSelectedIndex(null);
    setTimedOut(false);
    setScore(0);
    setStreak(0);
    setMaxStreak(0);
    setSecondsLeft(SECONDS_PER_QUESTION);
    setAnswers([]);
    setOutcome(null);
    setError(null);
    setPhase('playing');
  }

  async function handleStartQuiz() {
    setError(null);
    if (mode === 'classic') {
      const nextQuestions = generateClassicQuizQuestions(
        CURATED_ENGLISH_MOVIES,
        questionCount,
        difficulty
      );
      beginSession(nextQuestions);
      return;
    }

    const cleanTopic = topic.trim();
    if (cleanTopic.length < 2) {
      setError('Enter a movie topic (at least 2 characters) to generate a custom quiz.');
      return;
    }

    setLoadingAi(true);
    try {
      const res = await api.generateAiQuiz({
        topic: cleanTopic,
        difficulty,
        count: questionCount,
      });
      beginSession(res.questions);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not generate a custom AI quiz right now. Try Classic Catalog Quiz instead.'
      );
    } finally {
      setLoadingAi(false);
    }
  }

  function handleSelectOption(idx: number) {
    if (!currentQuestion || isAnswered) return;
    const isCorrect = idx === currentQuestion.correctIndex;
    const nextStreak = isCorrect ? streak + 1 : 0;
    const earned = calculateAnswerPoints({
      isCorrect,
      difficulty: currentQuestion.difficulty,
      currentStreak: streak,
      timedMode,
      secondsLeft,
      secondsPerQuestion: SECONDS_PER_QUESTION,
    });

    setSelectedIndex(idx);
    setScore((prev) => prev + earned);
    setStreak(nextStreak);
    setMaxStreak((prev) => Math.max(prev, nextStreak));
    setAnswers((prev) => [
      ...prev,
      {
        question: currentQuestion,
        selectedIndex: idx,
        timedOut: false,
        isCorrect,
        pointsEarned: earned,
      },
    ]);
  }

  function handleNextQuestion() {
    if (currentIndex + 1 < questions.length) {
      setCurrentIndex((prev) => prev + 1);
      setSelectedIndex(null);
      setTimedOut(false);
      setSecondsLeft(SECONDS_PER_QUESTION);
      return;
    }

    const correctCount = answers.filter((a) => a.isCorrect).length;
    const finalOutcome = evaluateQuizOutcome({
      score,
      correctCount,
      totalCount: questions.length,
      maxStreak,
    });
    const nextStats = updateQuizStats(stats, finalOutcome);
    setStats(nextStats);
    setOutcome(finalOutcome);
    setPhase('results');
    try {
      localStorage.setItem(QUIZ_STATS_KEY, JSON.stringify(nextStats));
    } catch {
      // ignore storage errors
    }
  }

  return (
    <div className="hero-grid-surface h-full overflow-y-auto px-4 sm:px-8 py-6">
      <div className="mx-auto max-w-4xl space-y-6 pb-10">
        {phase === 'setup' && (
          <>
            {/* Header */}
            <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/[0.08] pb-5">
              <div className="space-y-1">
                <p className="font-mono text-xs text-[#f062a2] tracking-wide">
                  CineMind Mini-Game
                </p>
                <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-white">
                  Movie Trivia &amp; Quiz
                </h1>
                <p className="text-sm text-zinc-400">
                  Test your knowledge of English cinema with classic film clues or fresh AI-generated rounds.
                </p>
              </div>
              <button
                type="button"
                onClick={onBackToChat}
                className="inline-flex h-9 items-center gap-1.5 rounded-md border border-white/[0.12] bg-[#1a1d26] px-3.5 text-xs font-medium text-zinc-200 transition-colors hover:border-[#f062a2]/50 hover:text-white whitespace-nowrap shrink-0"
              >
                <MessageSquare className="h-3.5 w-3.5" />
                Back to Chat
              </button>
            </div>

            {/* Personal Best Stats Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[
                { label: 'Best Score', value: String(stats.bestScore), accent: 'text-[#f062a2]' },
                { label: 'Best Streak', value: `${stats.bestStreak}`, accent: 'text-[#818cf8]' },
                { label: 'Accuracy', value: `${overallAccuracy}%`, accent: 'text-emerald-300' },
                { label: 'Games Played', value: String(stats.gamesPlayed), accent: 'text-white' },
              ].map((stat) => (
                <div key={stat.label} className="cinema-glass rounded-xl px-4 py-3.5">
                  <p className="font-mono text-[11px] uppercase tracking-wider text-zinc-500">
                    {stat.label}
                  </p>
                  <p className={`mt-1 font-display text-2xl font-bold tabular-nums ${stat.accent}`}>
                    {stat.value}
                  </p>
                </div>
              ))}
            </div>

            {/* Mode Selector */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <button
                type="button"
                onClick={() => {
                  setMode('classic');
                  setError(null);
                }}
                aria-pressed={mode === 'classic'}
                className={`rounded-xl border p-5 text-left transition-colors ${
                  mode === 'classic'
                    ? 'border-[#f062a2] bg-[#f062a2]/10'
                    : 'border-white/[0.09] bg-[#1a1d26]/85 hover:border-white/[0.2]'
                }`}
              >
                <div className="flex items-center gap-2.5 text-white">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#f062a2]/20 text-[#f48fb1]">
                    <Film className="h-4.5 w-4.5" />
                  </span>
                  <span className="font-display text-base font-semibold">Classic Catalog Quiz</span>
                </div>
                <p className="mt-2.5 text-xs leading-relaxed text-zinc-400">
                  Instant rounds built from curated English movies—guess directors, lead stars, release years, taglines, and plot clues.
                </p>
              </button>

              <button
                type="button"
                onClick={() => {
                  setMode('ai');
                  setError(null);
                }}
                aria-pressed={mode === 'ai'}
                className={`rounded-xl border p-5 text-left transition-colors ${
                  mode === 'ai'
                    ? 'border-[#5a57ea] bg-[#5a57ea]/14'
                    : 'border-white/[0.09] bg-[#1a1d26]/85 hover:border-white/[0.2]'
                }`}
              >
                <div className="flex items-center gap-2.5 text-white">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#5a57ea]/25 text-[#a5b4fc]">
                    <Sparkles className="h-4.5 w-4.5" />
                  </span>
                  <span className="font-display text-base font-semibold">AI Custom Topic Quiz</span>
                </div>
                <p className="mt-2.5 text-xs leading-relaxed text-zinc-400">
                  Pick any English movie theme, franchise, director, or decade and let CineMind AI craft fresh trivia questions live.
                </p>
              </button>
            </div>

            {/* Configuration Panel */}
            <div className="cinema-glass rounded-xl p-5 sm:p-6 space-y-5">
              {mode === 'ai' && (
                <div className="space-y-3 border-b border-white/[0.08] pb-5">
                  <label htmlFor="quiz-topic-input" className="block text-sm font-medium text-zinc-100">
                    Trivia Topic
                  </label>
                  <input
                    id="quiz-topic-input"
                    type="text"
                    value={topic}
                    onChange={(e) => setTopic(e.target.value)}
                    placeholder="e.g., 90s Sci-Fi Classics, James Bond, Pixar..."
                    maxLength={100}
                    className="w-full rounded-md border border-white/[0.12] bg-[#13151c] px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:border-[#5a57ea] focus:outline-none"
                  />
                  <div className="flex flex-wrap gap-2">
                    {QUIZ_PRESET_TOPICS.map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setTopic(preset)}
                        className={`rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                          topic === preset
                            ? 'border-[#5a57ea] bg-[#5a57ea]/25 text-white'
                            : 'border-white/[0.09] bg-[#13151c]/70 text-zinc-400 hover:text-zinc-100'
                        }`}
                      >
                        {preset}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
                {/* Difficulty */}
                <div className="space-y-2">
                  <p className="text-xs font-mono uppercase tracking-wider text-zinc-400">Difficulty</p>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(['easy', 'medium', 'hard'] as const).map((lvl) => (
                      <button
                        key={lvl}
                        type="button"
                        onClick={() => setDifficulty(lvl)}
                        className={`rounded-md border py-2 text-xs font-medium capitalize transition-colors ${
                          difficulty === lvl
                            ? 'border-[#f062a2] bg-[#f062a2]/20 text-white'
                            : 'border-white/[0.09] bg-[#13151c] text-zinc-400 hover:text-zinc-100'
                        }`}
                      >
                        {lvl}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Round Length */}
                <div className="space-y-2">
                  <p className="text-xs font-mono uppercase tracking-wider text-zinc-400">Questions</p>
                  <div className="grid grid-cols-2 gap-1.5">
                    {([5, 10] as const).map((cnt) => (
                      <button
                        key={cnt}
                        type="button"
                        onClick={() => setQuestionCount(cnt)}
                        className={`rounded-md border py-2 text-xs font-medium transition-colors ${
                          questionCount === cnt
                            ? 'border-[#5a57ea] bg-[#5a57ea]/25 text-white'
                            : 'border-white/[0.09] bg-[#13151c] text-zinc-400 hover:text-zinc-100'
                        }`}
                      >
                        {cnt} Questions
                      </button>
                    ))}
                  </div>
                </div>

                {/* Speed Timer */}
                <div className="space-y-2">
                  <p className="text-xs font-mono uppercase tracking-wider text-zinc-400">
                    Speed Timer ({SECONDS_PER_QUESTION}s)
                  </p>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={timedMode}
                    onClick={() => setTimedMode((prev) => !prev)}
                    className={`flex w-full items-center justify-between rounded-md border px-3 py-2 text-xs font-medium transition-colors ${
                      timedMode
                        ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-200'
                        : 'border-white/[0.09] bg-[#13151c] text-zinc-400'
                    }`}
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <Clock className="h-3.5 w-3.5" />
                      {timedMode ? 'Timer On (+bonus pts)' : 'Relaxed (No timer)'}
                    </span>
                  </button>
                </div>
              </div>

              {error && (
                <p
                  role="alert"
                  className="rounded-lg border border-[#f062a2]/40 bg-[#f062a2]/10 px-3.5 py-2.5 text-xs text-pink-100"
                >
                  {error}
                </p>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <p className="font-mono text-xs text-zinc-500">
                  Tip: Use keys 1–4 to answer and Enter for the next question.
                </p>
                <button
                  type="button"
                  onClick={handleStartQuiz}
                  disabled={loadingAi}
                  className="inline-flex h-10 items-center justify-center gap-2 rounded-sm bg-[#f062a2] px-6 text-sm font-semibold text-[#13151c] transition-colors hover:bg-[#f47bb2] disabled:opacity-55 whitespace-nowrap shrink-0"
                >
                  {loadingAi ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Generating Quiz…
                    </>
                  ) : mode === 'classic' ? (
                    <>
                      Start Classic Quiz
                      <ArrowRight className="h-4 w-4" />
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-4 w-4" />
                      Generate AI Quiz
                    </>
                  )}
                </button>
              </div>
            </div>
          </>
        )}

        {phase === 'playing' && currentQuestion && (
          <div className="space-y-5 animate-fade-rise">
            {/* Active HUD */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-4 text-xs font-mono">
                <span className="text-zinc-300 tabular-nums">
                  Question <strong className="text-white">{currentIndex + 1}</strong> / {questions.length}
                </span>
                <span className="text-zinc-500">·</span>
                <span className="text-[#f48fb1] font-medium tabular-nums">
                  {score} pts
                </span>
                {streak > 0 && (
                  <>
                    <span className="text-zinc-500">·</span>
                    <span className="inline-flex items-center gap-1 text-amber-300 tabular-nums">
                      <Flame className="h-3.5 w-3.5 fill-amber-300/20" />
                      {streak} streak
                    </span>
                  </>
                )}
              </div>

              <div className="flex items-center gap-3">
                {timedMode && (
                  <span
                    className={`inline-flex items-center gap-1.5 font-mono text-xs font-medium tabular-nums ${
                      secondsLeft <= 5 && !isAnswered ? 'text-[#f062a2]' : 'text-zinc-300'
                    }`}
                  >
                    <Clock className="h-3.5 w-3.5" />
                    {isAnswered ? 'Locked' : `${secondsLeft}s`}
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => setPhase('setup')}
                  className="text-xs font-medium text-zinc-400 hover:text-white transition-colors whitespace-nowrap"
                >
                  Exit Quiz
                </button>
              </div>
            </div>

            {/* Progress & optional timer bar */}
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.08]">
              <div
                className="h-full bg-gradient-to-r from-[#5a57ea] to-[#f062a2] transition-all duration-300"
                style={{
                  width: `${Math.round(((currentIndex + (isAnswered ? 1 : 0)) / questions.length) * 100)}%`,
                }}
              />
            </div>

            {/* Main Question Card */}
            <div className="chat-panel-surface rounded-xl border border-white/[0.1] p-5 sm:p-7 space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-5">
                <div className="space-y-2.5 flex-1 min-w-0">
                  <div className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-wider text-zinc-400">
                    <span className="text-[#818cf8]">{currentQuestion.category}</span>
                    <span aria-hidden="true">·</span>
                    <span>{currentQuestion.difficulty}</span>
                  </div>
                  <h2 className="font-display text-xl sm:text-2xl font-semibold leading-snug text-white">
                    {currentQuestion.prompt}
                  </h2>
                </div>

                {currentQuestion.posterUrl && (!currentQuestion.hidePosterUntilAnswered || isAnswered) && (
                  <img
                    src={currentQuestion.posterUrl}
                    alt={currentQuestion.movieTitle || 'Movie poster'}
                    className="hidden sm:block h-28 w-20 shrink-0 rounded-lg border border-white/[0.12] object-cover shadow-lg"
                  />
                )}
                {currentQuestion.posterUrl && currentQuestion.hidePosterUntilAnswered && !isAnswered && (
                  <div
                    aria-hidden="true"
                    className="hidden sm:flex h-28 w-20 shrink-0 items-center justify-center rounded-lg border border-dashed border-white/[0.18] bg-[#1a1d26] text-2xl font-display font-bold text-zinc-600"
                  >
                    ?
                  </div>
                )}
              </div>

              {timedMode && !isAnswered && (
                <div className="h-1 w-full overflow-hidden rounded-full bg-white/[0.06]">
                  <div
                    className={`h-full transition-all duration-1000 linear ${
                      secondsLeft <= 5 ? 'bg-[#f062a2]' : 'bg-[#5a57ea]'
                    }`}
                    style={{ width: `${Math.max(0, (secondsLeft / SECONDS_PER_QUESTION) * 100)}%` }}
                  />
                </div>
              )}

              {/* Answer Choices */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {currentQuestion.options.map((opt, idx) => {
                  const isCorrectOpt = idx === currentQuestion.correctIndex;
                  const isSelectedOpt = idx === selectedIndex;

                  let styleClasses =
                    'border-white/[0.12] bg-[#1a1d26] text-zinc-100 hover:border-[#5a57ea]/70 hover:bg-[#222634]';
                  if (isAnswered) {
                    if (isCorrectOpt) {
                      styleClasses = 'border-emerald-400/70 bg-emerald-500/18 text-emerald-50';
                    } else if (isSelectedOpt) {
                      styleClasses = 'border-[#f062a2]/80 bg-[#f062a2]/18 text-pink-50';
                    } else {
                      styleClasses = 'border-white/[0.06] bg-[#14161e] text-zinc-500';
                    }
                  }

                  return (
                    <button
                      key={`${currentQuestion.id}-${idx}`}
                      type="button"
                      disabled={isAnswered}
                      onClick={() => handleSelectOption(idx)}
                      className={`flex items-center gap-3.5 rounded-lg border px-4 py-3.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f062a2] disabled:cursor-default ${styleClasses}`}
                    >
                      <span
                        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-md font-mono text-xs font-semibold ${
                          isAnswered && isCorrectOpt
                            ? 'bg-emerald-400/25 text-emerald-200'
                            : isAnswered && isSelectedOpt
                            ? 'bg-[#f062a2]/30 text-pink-100'
                            : 'bg-white/[0.07] text-zinc-300'
                        }`}
                      >
                        {OPTION_LABELS[idx]}
                      </span>
                      <span className="flex-1 text-sm font-medium leading-snug">{opt}</span>
                      {isAnswered && isCorrectOpt && (
                        <CheckCircle2 className="h-4.5 w-4.5 shrink-0 text-emerald-300" />
                      )}
                      {isAnswered && isSelectedOpt && !isCorrectOpt && (
                        <XCircle className="h-4.5 w-4.5 shrink-0 text-[#f48fb1]" />
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Feedback & Explanation */}
              {isAnswered && (
                <div className="rounded-lg border border-white/[0.09] bg-[#14161e]/90 p-4 space-y-3 animate-fade-rise">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p
                      className={`text-sm font-semibold ${
                        selectedIndex === currentQuestion.correctIndex
                          ? 'text-emerald-300'
                          : 'text-[#f48fb1]'
                      }`}
                    >
                      {timedOut
                        ? "Time's up!"
                        : selectedIndex === currentQuestion.correctIndex
                        ? `Correct! +${answers[answers.length - 1]?.pointsEarned ?? 0} pts`
                        : 'Not quite!'}
                    </p>
                    <button
                      type="button"
                      onClick={() =>
                        onAskInChat(
                          `Tell me an interesting behind-the-scenes fact about ${
                            currentQuestion.movieTitle || currentQuestion.options[currentQuestion.correctIndex]
                          }.`
                        )
                      }
                      className="text-xs font-medium text-[#a5b4fc] hover:text-white transition-colors whitespace-nowrap"
                    >
                      Ask AI for fun facts →
                    </button>
                  </div>
                  <p className="text-sm leading-relaxed text-zinc-300">
                    {currentQuestion.explanation}
                  </p>
                  <div className="flex justify-end pt-1">
                    <button
                      ref={advanceBtnRef}
                      type="button"
                      onClick={handleNextQuestion}
                      className="inline-flex h-9 items-center gap-1.5 rounded-sm bg-[#f062a2] px-5 text-xs font-semibold text-[#13151c] transition-colors hover:bg-[#f47bb2] whitespace-nowrap"
                    >
                      {currentIndex + 1 < questions.length ? 'Next Question' : 'See Results'}
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {phase === 'results' && outcome && (
          <div className="space-y-6 animate-fade-rise">
            {/* Summary Banner */}
            <div className="chat-panel-surface rounded-xl border border-white/[0.1] p-6 sm:p-8 text-center space-y-4">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-[#f062a2]/20 text-[#f062a2]">
                <Trophy className="h-6 w-6" />
              </div>
              <div className="space-y-1">
                <p className="font-mono text-xs uppercase tracking-widest text-[#a5b4fc]">
                  Final Rank
                </p>
                <h1 className="font-display text-3xl sm:text-4xl font-bold text-white">
                  {outcome.rankTitle}
                </h1>
                <p className="mx-auto max-w-md text-sm text-zinc-400">
                  {outcome.rankSummary}
                </p>
              </div>

              <div className="mx-auto grid max-w-lg grid-cols-3 gap-3 pt-2">
                <div className="rounded-lg bg-[#14161e] border border-white/[0.08] p-3">
                  <p className="font-mono text-[11px] text-zinc-500">Score</p>
                  <p className="mt-0.5 font-display text-2xl font-bold tabular-nums text-[#f062a2]">
                    {outcome.score}
                  </p>
                </div>
                <div className="rounded-lg bg-[#14161e] border border-white/[0.08] p-3">
                  <p className="font-mono text-[11px] text-zinc-500">Correct</p>
                  <p className="mt-0.5 font-display text-2xl font-bold tabular-nums text-emerald-300">
                    {outcome.correctCount}/{outcome.totalCount}
                  </p>
                </div>
                <div className="rounded-lg bg-[#14161e] border border-white/[0.08] p-3">
                  <p className="font-mono text-[11px] text-zinc-500">Best Streak</p>
                  <p className="mt-0.5 font-display text-2xl font-bold tabular-nums text-[#818cf8]">
                    {outcome.maxStreak}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-3 pt-3">
                <button
                  type="button"
                  onClick={handleStartQuiz}
                  disabled={loadingAi}
                  className="inline-flex h-10 items-center gap-1.5 rounded-sm bg-[#f062a2] px-5 text-xs font-semibold text-[#13151c] transition-colors hover:bg-[#f47bb2] disabled:opacity-55 whitespace-nowrap"
                >
                  {loadingAi ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <RotateCcw className="h-3.5 w-3.5" />
                  )}
                  Play Again
                </button>
                <button
                  type="button"
                  onClick={() => setPhase('setup')}
                  className="inline-flex h-10 items-center gap-1.5 rounded-sm border border-white/[0.12] bg-[#1a1d26] px-5 text-xs font-medium text-zinc-100 hover:bg-[#242836] transition-colors whitespace-nowrap"
                >
                  New Topic / Mode
                </button>
                <button
                  type="button"
                  onClick={onBackToChat}
                  className="inline-flex h-10 items-center gap-1.5 rounded-sm border border-white/[0.12] bg-[#1a1d26] px-5 text-xs font-medium text-zinc-100 hover:bg-[#242836] transition-colors whitespace-nowrap"
                >
                  Back to Chat
                </button>
              </div>
            </div>

            {/* Answer Review */}
            <div className="space-y-3">
              <h2 className="font-display text-lg font-semibold text-white">Round Recap</h2>
              <div className="space-y-2.5">
                {answers.map((item, idx) => (
                  <div
                    key={`${item.question.id}-review`}
                    className="cinema-glass rounded-xl p-4 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <p className="text-sm font-medium text-zinc-100">
                        <span className="font-mono text-xs text-zinc-500 mr-2">Q{idx + 1}.</span>
                        {item.question.prompt}
                      </p>
                      {item.isCorrect ? (
                        <CheckCircle2 className="h-4.5 w-4.5 shrink-0 text-emerald-300" />
                      ) : (
                        <XCircle className="h-4.5 w-4.5 shrink-0 text-[#f48fb1]" />
                      )}
                    </div>
                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
                      <span className="text-emerald-300">
                        Answer: {item.question.options[item.question.correctIndex]}
                      </span>
                      {!item.isCorrect && (
                        <span className="text-zinc-400">
                          {item.timedOut
                            ? 'Your pick: Timed out'
                            : `Your pick: ${item.selectedIndex !== null ? item.question.options[item.selectedIndex] : '—'}`}
                        </span>
                      )}
                    </div>
                    <p className="text-xs leading-relaxed text-zinc-400">
                      {item.question.explanation}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
