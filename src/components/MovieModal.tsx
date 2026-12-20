import { useEffect, useState } from 'react';
import { Eye, EyeOff, MessageSquare, Scale, Star, X } from 'lucide-react';
import type { MovieRecord } from '../shared/types';
import { MoviePoster } from './MoviePoster';

interface MovieModalProps {
  movie: MovieRecord | null;
  onClose: () => void;
  onAskAbout: (prompt: string) => void;
  onCompare: (movie: MovieRecord) => void;
}

export function MovieModal({ movie, onClose, onAskAbout, onCompare }: MovieModalProps) {
  const [showSpoiler, setShowSpoiler] = useState(false);

  useEffect(() => {
    setShowSpoiler(false);
  }, [movie?.id]);

  useEffect(() => {
    if (!movie) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [movie, onClose]);

  if (!movie) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={`${movie.title} details`}
      onClick={onClose}
    >
      <div
        className="cinema-glass relative w-full max-w-3xl max-h-[90vh] overflow-y-auto rounded-xl p-6 sm:p-8 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close movie details"
          className="absolute right-4 top-4 flex h-9 w-9 items-center justify-center rounded-lg text-zinc-400 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E11D48]"
        >
          <X className="h-5 w-5" />
        </button>

        <div className="grid gap-6 sm:grid-cols-[200px_1fr]">
          <div className="mx-auto w-44 sm:mx-0 sm:w-full shrink-0">
            <MoviePoster movie={movie} />
          </div>

          <div className="space-y-4 min-w-0">
            <div className="space-y-1.5 pr-8">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-zinc-400 font-mono tabular-nums">
                <span>{movie.year}</span>
                <span aria-hidden="true">·</span>
                <span>{movie.runtimeMinutes} min</span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 text-amber-300">
                  <Star className="h-3.5 w-3.5 fill-amber-300 text-amber-300" />
                  {movie.rating.toFixed(1)}
                </span>
              </div>
              <h2 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-white">
                {movie.title}
              </h2>
              <p className="text-sm text-zinc-400">
                {movie.genres.join(' · ')}
              </p>
              {movie.tagline && (
                <p className="pt-1 text-sm italic text-zinc-300/90">“{movie.tagline}”</p>
              )}
            </div>

            <p className="text-[15px] leading-relaxed text-zinc-200">{movie.overview}</p>

            <div className="grid gap-3 pt-2 border-t border-white/[0.08] text-sm">
              <div className="flex flex-wrap gap-x-2">
                <span className="text-zinc-500">Director</span>
                <span className="text-zinc-200 font-medium">{movie.director}</span>
              </div>
              {movie.cast.length > 0 && (
                <div className="flex flex-wrap gap-x-2">
                  <span className="text-zinc-500">Cast</span>
                  <span className="text-zinc-200">{movie.cast.join(', ')}</span>
                </div>
              )}
              <div className="flex flex-wrap gap-x-2">
                <span className="text-zinc-500">Release Date</span>
                <span className="text-zinc-300 font-mono text-xs tabular-nums pt-0.5">
                  {movie.releaseDate}
                </span>
              </div>
            </div>

            {/* Spoiler-guarded ending breakdown */}
            <div className="rounded-lg border border-white/[0.08] bg-white/[0.02] p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs font-medium text-zinc-300">
                  Ending Explanation (Spoiler Protected)
                </span>
                <button
                  type="button"
                  onClick={() => setShowSpoiler((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium text-zinc-200 bg-white/[0.06] hover:bg-white/[0.12] transition-colors whitespace-nowrap shrink-0"
                >
                  {showSpoiler ? (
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
              {showSpoiler && (
                <p className="text-sm leading-relaxed text-zinc-300 pt-1">
                  {movie.endingExplanation}
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => {
                  onAskAbout(`Tell me about ${movie.title} (${movie.year}) and what makes it memorable.`);
                  onClose();
                }}
                className="inline-flex items-center gap-2 rounded-sm bg-[#f062a2] px-4 py-2.5 text-sm font-semibold text-[#13151c] transition-colors hover:bg-[#f47bb2] whitespace-nowrap shrink-0"
              >
                <MessageSquare className="h-4 w-4" />
                Ask CineMind
              </button>
              <button
                type="button"
                onClick={() => {
                  onCompare(movie);
                  onClose();
                }}
                className="inline-flex items-center gap-2 rounded-lg border border-white/10 bg-white/[0.04] px-4 py-2.5 text-sm font-medium text-zinc-200 transition-colors hover:bg-white/[0.09] whitespace-nowrap shrink-0"
              >
                <Scale className="h-4 w-4" />
                Compare Movie
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
