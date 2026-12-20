import { useEffect, useRef, useState } from 'react';
import {
  Compass,
  Eye,
  EyeOff,
  Film,
  Info,
  Menu,
  Mic,
  MicOff,
  RotateCcw,
  Search,
  SendHorizontal,
  Sparkles,
  Square,
  Star,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { ChatMessage, MovieRecord } from '../shared/types';
import { MarkdownText } from './MarkdownText';
import { MoviePoster } from './MoviePoster';

const CAPABILITY_CARDS = [
  {
    id: 'info',
    icon: Info,
    colorBg: 'bg-[#0ea5e9]',
    text: 'I can find you info on any English movie, cast, or director',
    prompt: 'Who directed Interstellar and what is it about?',
  },
  {
    id: 'ending',
    icon: Eye,
    colorBg: 'bg-[#ec4899]',
    text: 'I can explain confusing movie endings with spoiler protection',
    prompt: 'Explain the ending of Inception.',
  },
  {
    id: 'recommend',
    icon: Sparkles,
    colorBg: 'bg-[#6366f1]',
    text: 'I can suggest great English movies adapted to your taste',
    prompt: 'Recommend a science fiction movie.',
  },
  {
    id: 'spelling',
    icon: Search,
    colorBg: 'bg-[#22c55e]',
    text: 'I understand misspelled movie titles and typos seamlessly',
    prompt: 'Tell me about Avngers Endgam',
  },
];

const QUICK_CHIPS = [
  { label: 'Best Nolan movies', prompt: 'Best Christopher Nolan movies.' },
  { label: 'Compare two films', prompt: 'Compare Interstellar and Inception.' },
];

interface ChatViewProps {
  messages: ChatMessage[];
  trendingMovies: MovieRecord[];
  loadingTrending: boolean;
  sending: boolean;
  error: string | null;
  onSendMessage: (text: string) => void;
  onResetChat: () => void;
  onOpenDiscover: () => void;
  onOpenHistory: () => void;
  onInspectMovie: (movie: MovieRecord) => void;
  prefillText: string | null;
  onConsumePrefill: () => void;
  recognitionSupported: boolean;
  synthesisSupported: boolean;
  isListening: boolean;
  interimTranscript: string;
  speechError: string | null;
  onToggleListening: () => void;
  speakingMessageId: string | null;
  onSpeakMessage: (messageId: string, text: string) => void;
  autoSpeak: boolean;
  onToggleAutoSpeak: () => void;
}

export function ChatView({
  messages,
  trendingMovies,
  loadingTrending,
  sending,
  error,
  onSendMessage,
  onResetChat,
  onOpenDiscover,
  onOpenHistory,
  onInspectMovie,
  prefillText,
  onConsumePrefill,
  recognitionSupported,
  synthesisSupported,
  isListening,
  interimTranscript,
  speechError,
  onToggleListening,
  speakingMessageId,
  onSpeakMessage,
  autoSpeak,
  onToggleAutoSpeak,
}: ChatViewProps) {
  const [input, setInput] = useState('');
  const [revealedSpoilers, setRevealedSpoilers] = useState<Record<string, boolean>>({});
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (prefillText) {
      setInput(prefillText);
      onConsumePrefill();
      inputRef.current?.focus();
    }
  }, [prefillText, onConsumePrefill]);

  const lastMessage = messages[messages.length - 1];
  const isStreamingAssistant = Boolean(sending && lastMessage?.id.startsWith('stream-assistant-'));

  useEffect(() => {
    if (!scrollRef.current) return;
    if (messages.length === 0) {
      scrollRef.current.scrollTop = 0;
      return;
    }
    scrollRef.current.scrollTo({
      top: scrollRef.current.scrollHeight,
      behavior: isStreamingAssistant ? 'auto' : 'smooth',
    });
  }, [messages.length, lastMessage?.content.length, sending, isStreamingAssistant]);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || sending) return;
    onSendMessage(trimmed);
    setInput('');
  }

  const isEmpty = messages.length === 0;

  return (
    <div className="hero-grid-surface flex h-full w-full flex-col lg:flex-row overflow-y-auto lg:overflow-hidden">
      {/* LEFT HERO COLUMN */}
      <section className="relative flex shrink-0 flex-col justify-start overflow-hidden bg-[#050507] lg:w-[44%] lg:min-h-0 lg:border-r lg:border-white/[0.06]">
        {/* Absolute Cinema artwork (framed cleanly below copy on mobile, full-bleed on desktop) */}
        <div className="relative order-2 w-full shrink-0 aspect-[6/5] max-h-[520px] overflow-hidden lg:contents">
          <img
            src="/assets/aistudio/download_385d6357.jpg"
            alt="Absolute Cinema"
            referrerPolicy="no-referrer"
            className="pointer-events-none h-full w-full object-cover object-bottom select-none lg:absolute lg:inset-0"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-14 bg-gradient-to-b from-[#050507] to-transparent lg:inset-0 lg:h-auto lg:from-[#050507]/85 lg:via-[#050507]/35 lg:to-transparent"
          />
        </div>

        <div className="relative z-10 order-1 max-w-md space-y-5 px-6 pt-8 pb-4 sm:px-10 sm:pt-10 lg:order-none lg:px-12 lg:py-10">
          <p className="font-mono text-xs text-zinc-400 tracking-wide">
            Chat with CineMind AI
          </p>

          <h1 className="font-display text-4xl sm:text-5xl xl:text-[54px] font-bold leading-[1.06] tracking-tight text-white [text-wrap:balance]">
            Cinema, Movies &amp; Stars
          </h1>

          <p className="font-mono text-[13px] sm:text-sm leading-relaxed text-zinc-300/90">
            Answers, plots, cast details, spoiler-safe ending breakdowns, and typo-tolerant recommendations for English movies.
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="button"
              onClick={onOpenDiscover}
              className="inline-flex items-center gap-2 rounded-md border border-white/[0.16] bg-[#14161e]/85 px-4 py-2.5 text-xs font-medium text-zinc-100 backdrop-blur-sm transition-colors hover:border-[#f062a2]/60 hover:bg-[#1e212d] whitespace-nowrap shrink-0"
            >
              <Film className="h-3.5 w-3.5 text-[#f062a2]" />
              Browse Trending Movies
            </button>
            <button
              type="button"
              onClick={onToggleListening}
              disabled={!recognitionSupported || sending}
              className={`inline-flex items-center gap-2 rounded-md border px-4 py-2.5 text-xs font-medium backdrop-blur-sm transition-colors whitespace-nowrap shrink-0 disabled:opacity-45 ${
                isListening
                  ? 'border-[#f062a2] bg-[#f062a2]/25 text-white'
                  : 'border-white/[0.16] bg-[#14161e]/85 text-zinc-100 hover:border-[#5a57ea]/70 hover:bg-[#1e212d]'
              }`}
            >
              {isListening ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5 text-[#818cf8]" />}
              {isListening ? 'Stop Listening' : 'Voice Question'}
            </button>
          </div>
        </div>
      </section>

      {/* RIGHT INTERACTIVE CHAT PANEL (Matches reference dark bordered panel) */}
      <section
        aria-label="CineMind AI chat panel"
        className="flex flex-1 min-h-[540px] lg:min-h-0 flex-col p-3 sm:p-5 lg:p-6 lg:pl-0"
      >
        <div className="chat-panel-surface flex flex-1 min-h-0 flex-col overflow-hidden rounded-xl border border-white/[0.09]">
          {/* Scrollable Chat Stream */}
          <div ref={scrollRef} className="flex-1 overflow-y-auto px-4 sm:px-6 py-5 space-y-5">
            {isEmpty ? (
              <div className="space-y-5 animate-fade-rise">
                {/* "I can:" bubble matching reference */}
                <div className="inline-flex rounded-full bg-[#252832] px-4 py-2 text-xs font-mono text-zinc-200">
                  Mmm.. I can :
                </div>

                {/* Stacked capability buttons with colored circular icons */}
                <div className="space-y-2.5 max-w-lg">
                  {CAPABILITY_CARDS.map((card) => {
                    const Icon = card.icon;
                    return (
                      <button
                        key={card.id}
                        type="button"
                        onClick={() => onSendMessage(card.prompt)}
                        disabled={sending}
                        className="flex w-full items-center gap-3.5 rounded-full border border-white/[0.14] bg-[#171a22]/90 px-3 py-2.5 text-left transition-colors hover:border-[#f062a2]/55 hover:bg-[#1e222d] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f062a2] disabled:opacity-50"
                      >
                        <span
                          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-white ${card.colorBg}`}
                          aria-hidden="true"
                        >
                          <Icon className="h-4 w-4" />
                        </span>
                        <span className="font-mono text-xs sm:text-[13px] leading-snug text-zinc-200">
                          {card.text}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Compact Trending English Movies Strip */}
                <div className="space-y-3 pt-3 border-t border-white/[0.07]">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-mono text-xs text-zinc-400">Trending English Movies</h2>
                    <button
                      type="button"
                      onClick={onOpenDiscover}
                      className="text-xs font-medium text-[#f062a2] hover:text-white transition-colors whitespace-nowrap"
                    >
                      View all
                    </button>
                  </div>

                  {loadingTrending ? (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      {Array.from({ length: 4 }).map((_, idx) => (
                        <div key={idx} className="aspect-[3/4] animate-pulse rounded-lg bg-white/[0.05]" />
                      ))}
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      {trendingMovies.slice(0, 4).map((movie) => (
                        <button
                          key={movie.id}
                          type="button"
                          onClick={() => onInspectMovie(movie)}
                          className="group space-y-1.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f062a2] rounded-lg"
                        >
                          <MoviePoster movie={movie} compact />
                          <div className="px-0.5 min-w-0">
                            <p className="truncate text-xs font-medium text-zinc-100 group-hover:text-white">
                              {movie.title}
                            </p>
                            <p className="flex items-center gap-1 text-[11px] font-mono tabular-nums text-zinc-500">
                              <span>{movie.year}</span>
                              <span aria-hidden="true">·</span>
                              <span className="inline-flex items-center gap-0.5 text-amber-300/90">
                                <Star className="h-2.5 w-2.5 fill-amber-300/90 text-amber-300/90" />
                                {movie.rating.toFixed(1)}
                              </span>
                            </p>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                {messages.map((msg) => {
                  const isUser = msg.role === 'user';
                  const spoilerOpen = Boolean(revealedSpoilers[msg.id]);
                  const movieCorrections = (msg.corrections ?? []).filter((c) => c.kind !== 'term');

                  return (
                    <article
                      key={msg.id}
                      className={`flex flex-col animate-fade-rise ${isUser ? 'items-end' : 'items-start'}`}
                    >
                      {isUser ? (
                        <div className="max-w-[82%] rounded-2xl rounded-br-sm bg-[#5a57ea] px-4 py-2.5 text-sm font-medium text-white shadow-sm">
                          <p className="whitespace-pre-wrap leading-relaxed">{msg.content}</p>
                        </div>
                      ) : (
                        <div className="w-full max-w-[94%] space-y-3">
                          <div className="rounded-2xl rounded-bl-sm bg-[#252832] px-4 py-3.5 text-sm text-zinc-100">
                            <MarkdownText content={msg.content} />

                            {/* Clean footer: spelling match note + Web Speech Listen/Stop */}
                            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.08] pt-2.5 text-xs">
                              <div className="min-w-0">
                                {movieCorrections.length > 0 && !msg.clarificationOptions && (
                                  <p className="text-zinc-400">
                                    Matched{' '}
                                    <span className="text-zinc-300">“{movieCorrections[0].original}”</span>{' '}
                                    →{' '}
                                    <span className="text-[#f48fb1] font-medium">
                                      {movieCorrections[0].corrected}
                                    </span>
                                  </p>
                                )}
                              </div>

                              <button
                                type="button"
                                onClick={() => onSpeakMessage(msg.id, msg.content)}
                                disabled={!synthesisSupported}
                                aria-label={
                                  speakingMessageId === msg.id
                                    ? 'Stop reading response'
                                    : 'Read response aloud'
                                }
                                aria-pressed={speakingMessageId === msg.id}
                                className={`ml-auto inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 disabled:opacity-40 ${
                                  speakingMessageId === msg.id
                                    ? 'bg-[#f062a2]/20 text-[#f9a8d4]'
                                    : 'bg-white/[0.06] text-zinc-300 hover:bg-white/[0.12] hover:text-white'
                                }`}
                              >
                                {speakingMessageId === msg.id ? (
                                  <>
                                    <Square className="h-3 w-3 fill-current" />
                                    Stop
                                  </>
                                ) : (
                                  <>
                                    <Volume2 className="h-3.5 w-3.5" />
                                    Listen
                                  </>
                                )}
                              </button>
                            </div>
                          </div>

                          {/* Ambiguity clarification options */}
                          {msg.clarificationOptions && msg.clarificationOptions.length > 0 && (
                            <div className="flex flex-wrap gap-2">
                              {msg.clarificationOptions.map((opt) => (
                                <button
                                  key={`${opt.title}-${opt.year}`}
                                  type="button"
                                  onClick={() => onSendMessage(`Tell me about ${opt.title} (${opt.year})`)}
                                  className="rounded-full border border-[#5a57ea]/60 bg-[#5a57ea]/15 px-3.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-[#5a57ea]/35 whitespace-nowrap"
                                >
                                  {opt.title} ({opt.year})
                                </button>
                              ))}
                            </div>
                          )}

                          {/* Spoiler Shield card */}
                          {msg.spoilerProtected && msg.spoilerSummary && (
                            <div className="rounded-xl border border-white/[0.1] bg-[#1a1d26] p-3.5 space-y-2">
                              <div className="flex items-center justify-between gap-3">
                                <span className="text-xs font-medium text-amber-200/90">
                                  Spoiler Warning — Ending Hidden
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setRevealedSpoilers((prev) => ({
                                      ...prev,
                                      [msg.id]: !prev[msg.id],
                                    }))
                                  }
                                  className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.08] px-3 py-1 text-xs font-medium text-white hover:bg-white/[0.15] transition-colors whitespace-nowrap shrink-0"
                                >
                                  {spoilerOpen ? (
                                    <>
                                      <EyeOff className="h-3.5 w-3.5" />
                                      Hide Ending
                                    </>
                                  ) : (
                                    <>
                                      <Eye className="h-3.5 w-3.5" />
                                      Reveal Ending
                                    </>
                                  )}
                                </button>
                              </div>
                              {spoilerOpen && (
                                <p className="text-sm leading-relaxed text-zinc-200 pt-1">
                                  {msg.spoilerSummary}
                                </p>
                              )}
                            </div>
                          )}

                          {/* Inline movie poster cards */}
                          {msg.movies && msg.movies.length > 0 && (
                            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pt-0.5 max-w-md">
                              {msg.movies.map((movie) => (
                                <button
                                  key={movie.id}
                                  type="button"
                                  onClick={() => onInspectMovie(movie)}
                                  className="group flex flex-col gap-1.5 rounded-lg text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f062a2]"
                                >
                                  <MoviePoster movie={movie} compact />
                                  <div className="min-w-0 px-0.5">
                                    <p className="truncate text-xs font-medium text-zinc-200 group-hover:text-white">
                                      {movie.title}
                                    </p>
                                    <p className="text-[11px] font-mono tabular-nums text-zinc-500">
                                      {movie.year} · {movie.rating.toFixed(1)}
                                    </p>
                                  </div>
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </article>
                  );
                })}

                {sending && !isStreamingAssistant && (
                  <div className="flex items-center gap-2.5 text-xs font-mono text-zinc-400" aria-live="polite">
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#252832] px-3 py-2">
                      <span className="typing-dot h-1.5 w-1.5 rounded-full bg-[#f062a2]" />
                      <span className="typing-dot h-1.5 w-1.5 rounded-full bg-[#5a57ea]" />
                      <span className="typing-dot h-1.5 w-1.5 rounded-full bg-[#f062a2]" />
                    </span>
                    <span>Thinking about cinema…</span>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Bottom Composer Dock (matches reference chip strip + rounded input + Re./Browse/Menu bar) */}
          <div className="border-t border-white/[0.08] bg-[#13151c]/95 px-4 sm:px-5 py-3.5 space-y-2.5">
            {(error || speechError) && (
              <p
                role="alert"
                className="rounded-lg border border-[#f062a2]/40 bg-[#f062a2]/10 px-3 py-2 text-xs text-pink-100"
              >
                {error || speechError}
              </p>
            )}

            {isListening && (
              <div
                role="status"
                aria-live="polite"
                className="flex items-center justify-between gap-3 rounded-lg border border-[#f062a2]/45 bg-[#f062a2]/12 px-3 py-2 text-xs text-pink-100"
              >
                <span className="truncate font-mono">
                  Listening… {interimTranscript ? `“${interimTranscript}”` : 'Speak now'}
                </span>
                <button
                  type="button"
                  onClick={onToggleListening}
                  className="font-medium text-white hover:underline whitespace-nowrap shrink-0"
                >
                  Stop
                </button>
              </div>
            )}

            {/* Quick suggestion chips row + auto-speak toggle */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                {QUICK_CHIPS.map((chip) => (
                  <button
                    key={chip.label}
                    type="button"
                    disabled={sending}
                    onClick={() => onSendMessage(chip.prompt)}
                    className="rounded-full border border-white/[0.15] bg-transparent px-3 py-1 font-mono text-[11px] text-zinc-300 transition-colors hover:border-[#f062a2]/60 hover:text-white disabled:opacity-40 whitespace-nowrap"
                  >
                    {chip.label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={onToggleAutoSpeak}
                disabled={!synthesisSupported}
                aria-label={autoSpeak ? 'Turn off auto-speak replies' : 'Turn on auto-speak replies'}
                aria-pressed={autoSpeak}
                title={autoSpeak ? 'Auto-speak replies: On' : 'Auto-speak replies: Off'}
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap disabled:opacity-40 ${
                  autoSpeak
                    ? 'bg-[#5a57ea]/25 text-[#c7d2fe]'
                    : 'text-zinc-400 hover:bg-white/[0.06] hover:text-zinc-200'
                }`}
              >
                {autoSpeak ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
                <span>{autoSpeak ? 'Voice On' : 'Voice Off'}</span>
              </button>
            </div>

            {/* Rounded pill input + action icons row matching reference bottom bar */}
            <div className="flex items-center gap-2.5 sm:gap-4">
              <form
                onSubmit={handleSubmit}
                className="flex flex-1 min-w-0 items-center gap-1.5 rounded-full border border-white/[0.1] bg-[#1d2028] pl-4 pr-1.5 py-1.5 focus-within:border-[#5a57ea]"
              >
                <input
                  ref={inputRef}
                  type="text"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder="Write a movie question…"
                  aria-label="Message CineMind AI"
                  maxLength={2000}
                  className="min-w-0 flex-1 bg-transparent text-sm text-white placeholder:text-zinc-500 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={onToggleListening}
                  disabled={!recognitionSupported || sending}
                  aria-label={isListening ? 'Stop voice input' : 'Start voice input'}
                  aria-pressed={isListening}
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition-colors disabled:opacity-40 ${
                    isListening
                      ? 'bg-[#f062a2] text-[#13151c]'
                      : 'text-zinc-400 hover:bg-white/[0.08] hover:text-white'
                  }`}
                >
                  {isListening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                </button>
                <button
                  type="submit"
                  disabled={!input.trim() || sending}
                  aria-label="Send message"
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#2a2e3a] text-zinc-200 transition-colors hover:bg-[#5a57ea] hover:text-white disabled:opacity-35"
                >
                  <SendHorizontal className="h-4 w-4" />
                </button>
              </form>

              <div className="hidden sm:flex items-center gap-3 shrink-0 text-[11px] text-zinc-400">
                <button
                  type="button"
                  onClick={onResetChat}
                  aria-label="Reset chat"
                  className="flex flex-col items-center gap-0.5 hover:text-white transition-colors px-1"
                >
                  <RotateCcw className="h-4 w-4" />
                  <span>Reset</span>
                </button>
                <button
                  type="button"
                  onClick={onOpenDiscover}
                  aria-label="Browse movies"
                  className="flex flex-col items-center gap-0.5 hover:text-white transition-colors px-1"
                >
                  <Compass className="h-4 w-4" />
                  <span>Browse</span>
                </button>
                <button
                  type="button"
                  onClick={onOpenHistory}
                  aria-label="Open history menu"
                  className="flex flex-col items-center gap-0.5 hover:text-white transition-colors px-1"
                >
                  <Menu className="h-4 w-4" />
                  <span>Menu</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
