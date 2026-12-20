import { useEffect, useState } from 'react';
import { Search, Star, X } from 'lucide-react';
import { ALL_GENRES } from '../shared/movieCatalog';
import type { MovieRecord } from '../shared/types';
import { api } from '../services/api';
import { MoviePoster } from './MoviePoster';

interface DiscoverViewProps {
  onInspectMovie: (movie: MovieRecord) => void;
}

const YEAR_OPTIONS = ['all', '2024', '2023', '2022', '2019', '2017', '2016', '2015', '2014', '2010', '2009', '2008', '2006', '1999', '1998', '1994'];

export function DiscoverView({ onInspectMovie }: DiscoverViewProps) {
  const [query, setQuery] = useState('');
  const [genre, setGenre] = useState('all');
  const [year, setYear] = useState('all');
  const [movies, setMovies] = useState<MovieRecord[]>([]);
  const [source, setSource] = useState<'tmdb' | 'catalog'>('catalog');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const timer = setTimeout(async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await api.searchMovies({ q: query, genre, year });
        if (active) {
          setMovies(res.movies);
          setSource(res.source);
        }
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : 'Could not load movies.');
        }
      } finally {
        if (active) setLoading(false);
      }
    }, 180);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [query, genre, year]);

  return (
    <div className="hero-grid-surface h-full overflow-y-auto px-4 sm:px-8 py-6">
      <div className="mx-auto max-w-6xl space-y-6 pb-8">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/[0.08] pb-5">
          <div className="space-y-1">
            <h1 className="font-display text-3xl font-semibold tracking-tight text-white">
              Discover English Movies
            </h1>
            <p className="text-sm text-zinc-400">
              Search by title, actor, director, genre, or release year — typo tolerant.
            </p>
          </div>
          <span className="text-xs text-zinc-500">
            {source === 'tmdb' ? 'Live TMDB + Catalog' : 'Curated English Catalog'}
          </span>
        </div>

        {/* Search & filters */}
        <div className="flex flex-col gap-3 md:flex-row md:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Try searching ‘Inseptiom’, ‘Christopher Nolan’, or ‘Sci-Fi’…"
              aria-label="Search English movies"
              className="w-full rounded-full border border-white/[0.1] bg-[#1d2028] py-2.5 pl-10 pr-9 text-sm text-white placeholder:text-zinc-500 focus:border-[#f062a2] focus:outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear search query"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-zinc-500 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <select
            aria-label="Filter by genre"
            value={genre}
            onChange={(e) => setGenre(e.target.value)}
            className="rounded-full border border-white/[0.1] bg-[#1d2028] px-4 py-2.5 text-sm text-zinc-200 focus:border-[#5a57ea] focus:outline-none"
          >
            <option value="all">All Genres</option>
            {ALL_GENRES.map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by release year"
            value={year}
            onChange={(e) => setYear(e.target.value)}
            className="rounded-full border border-white/[0.1] bg-[#1d2028] px-4 py-2.5 text-sm text-zinc-200 font-mono tabular-nums focus:border-[#5a57ea] focus:outline-none"
          >
            {YEAR_OPTIONS.map((y) => (
              <option key={y} value={y}>
                {y === 'all' ? 'All Years' : y}
              </option>
            ))}
          </select>
        </div>

        {error && (
          <p role="alert" className="rounded-lg border border-[#E11D48]/35 bg-[#E11D48]/10 px-4 py-3 text-sm text-rose-200">
            {error}
          </p>
        )}

        {loading ? (
          <div className="grid grid-cols-2 gap-5 sm:grid-cols-3 lg:grid-cols-5">
            {Array.from({ length: 10 }).map((_, idx) => (
              <div key={idx} className="space-y-2">
                <div className="aspect-[3/4] w-full animate-pulse rounded-lg bg-white/[0.05]" />
                <div className="h-4 w-4/5 animate-pulse rounded bg-white/[0.05]" />
                <div className="h-3 w-1/2 animate-pulse rounded bg-white/[0.04]" />
              </div>
            ))}
          </div>
        ) : movies.length === 0 ? (
          <div className="cinema-glass rounded-xl py-16 px-6 text-center space-y-3">
            <p className="font-display text-lg font-medium text-white">No movies matched your filters</p>
            <p className="text-sm text-zinc-400">
              Try a broader title, check the release year, or reset filters to browse the full catalog.
            </p>
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setGenre('all');
                setYear('all');
              }}
              className="mt-2 rounded-lg bg-white/[0.08] px-4 py-2 text-sm font-medium text-white hover:bg-white/[0.14] transition-colors"
            >
              Reset Filters
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-5 sm:grid-cols-3 lg:grid-cols-5">
            {movies.map((movie) => (
              <button
                key={movie.id}
                type="button"
                onClick={() => onInspectMovie(movie)}
                className="group space-y-2.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E11D48] rounded-lg"
              >
                <MoviePoster movie={movie} />
                <div className="space-y-0.5 px-0.5">
                  <h2 className="truncate text-sm font-semibold text-zinc-100 group-hover:text-white">
                    {movie.title}
                  </h2>
                  <p className="flex items-center gap-1.5 text-xs font-mono tabular-nums text-zinc-400">
                    <span>{movie.year}</span>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1 text-amber-300/90">
                      <Star className="h-3 w-3 fill-amber-300/90 text-amber-300/90" />
                      {movie.rating.toFixed(1)}
                    </span>
                  </p>
                  <p className="truncate text-xs text-zinc-500">{movie.genres.join(', ')}</p>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
