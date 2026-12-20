import { useState } from 'react';
import { Film } from 'lucide-react';
import type { MovieRecord } from '../shared/types';

interface MoviePosterProps {
  movie: MovieRecord;
  className?: string;
  compact?: boolean;
}

export function MoviePoster({ movie, className = '', compact = false }: MoviePosterProps) {
  const [imgFailed, setImgFailed] = useState(false);

  const showImage = Boolean(movie.posterUrl && !imgFailed);

  return (
    <div
      className={`relative aspect-[3/4] w-full overflow-hidden rounded-lg bg-[#12151f] ${className}`}
      style={{
        backgroundImage: `radial-gradient(circle at 22% 18%, ${movie.accentTo}88 0%, transparent 62%), linear-gradient(155deg, ${movie.accentFrom} 0%, #090b10 100%)`,
      }}
    >
      {showImage ? (
        <img
          src={movie.posterUrl!}
          alt={`${movie.title} poster`}
          referrerPolicy="no-referrer"
          loading="lazy"
          onError={() => setImgFailed(true)}
          className="h-full w-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.03]"
        />
      ) : (
        <div className="flex h-full w-full flex-col justify-between border border-white/[0.08] rounded-lg p-3.5 text-left">
          <div className="flex items-center justify-between text-white/50">
            <Film className={compact ? 'h-3.5 w-3.5' : 'h-4 w-4'} />
            <span className="font-mono text-[11px] tabular-nums">{movie.year}</span>
          </div>
          <div className="space-y-1.5">
            {!compact && movie.genres[0] && (
              <p className="text-[11px] font-medium text-white/45 tracking-wide">
                {movie.genres[0]}
              </p>
            )}
            <p
              className={`font-display font-semibold leading-tight tracking-tight text-white/95 ${
                compact ? 'text-xs line-clamp-2' : 'text-lg line-clamp-3'
              }`}
            >
              {movie.title}
            </p>
            {!compact && (
              <p className="text-[11px] text-white/55 truncate">
                {movie.director.split('&')[0].trim()}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
