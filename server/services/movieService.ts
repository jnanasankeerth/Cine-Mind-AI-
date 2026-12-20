import { filterCatalogMovies } from '../../src/shared/fuzzy';
import type { MovieRecord } from '../../src/shared/types';
import { getCatalogMovieById, listCatalogMovies } from '../database/db';

const TMDB_BASE = 'https://api.themoviedb.org/3';
const TMDB_IMAGE_BASE = 'https://image.tmdb.org/t/p/w500';

const TMDB_GENRE_MAP: Record<number, string> = {
  28: 'Action',
  12: 'Adventure',
  16: 'Animation',
  35: 'Comedy',
  80: 'Crime',
  99: 'Documentary',
  18: 'Drama',
  10751: 'Family',
  14: 'Fantasy',
  36: 'History',
  27: 'Horror',
  10402: 'Music',
  9648: 'Mystery',
  10749: 'Romance',
  878: 'Science Fiction',
  53: 'Thriller',
  10752: 'War',
  37: 'Western',
};

export function isTmdbConfigured(): boolean {
  const key = process.env.TMDB_API_KEY?.trim();
  return Boolean(key && key.length > 8 && !key.startsWith('MY_'));
}

async function fetchTmdbJson<T>(endpoint: string, params: Record<string, string>): Promise<T | null> {
  if (!isTmdbConfigured()) return null;
  const apiKey = process.env.TMDB_API_KEY!.trim();
  const url = new URL(`${TMDB_BASE}${endpoint}`);
  url.searchParams.set('api_key', apiKey);
  url.searchParams.set('language', 'en-US');
  for (const [k, v] of Object.entries(params)) {
    url.searchParams.set(k, v);
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 7000);
  try {
    const res = await fetch(url.toString(), { signal: controller.signal });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

interface TmdbMovieSummary {
  id: number;
  title: string;
  original_language?: string;
  release_date?: string;
  genre_ids?: number[];
  vote_average?: number;
  overview?: string;
  poster_path?: string | null;
}

function mapTmdbSummary(item: TmdbMovieSummary): MovieRecord {
  const releaseDate = item.release_date || '2024-01-01';
  const year = Number(releaseDate.slice(0, 4)) || 2024;
  return {
    id: item.id,
    tmdbId: item.id,
    title: item.title,
    year,
    releaseDate,
    genres: (item.genre_ids ?? []).map((id) => TMDB_GENRE_MAP[id] || 'Cinema').slice(0, 3),
    director: 'See movie details',
    cast: [],
    rating: Math.round((item.vote_average ?? 7.0) * 10) / 10,
    runtimeMinutes: 120,
    tagline: '',
    overview: item.overview || 'Overview unavailable.',
    endingExplanation: 'Ask CineMind AI for a spoiler-protected ending explanation of this film.',
    posterUrl: item.poster_path ? `${TMDB_IMAGE_BASE}${item.poster_path}` : null,
    accentFrom: '#111827',
    accentTo: '#4c1d95',
    trending: true,
    source: 'tmdb',
  };
}

export async function getTrendingEnglishMovies(): Promise<{
  movies: MovieRecord[];
  source: 'tmdb' | 'catalog';
}> {
  if (isTmdbConfigured()) {
    const data = await fetchTmdbJson<{ results?: TmdbMovieSummary[] }>('/trending/movie/week', {});
    const englishOnly = (data?.results ?? [])
      .filter((m) => !m.original_language || m.original_language === 'en')
      .slice(0, 12)
      .map(mapTmdbSummary);

    if (englishOnly.length >= 4) {
      return { movies: englishOnly, source: 'tmdb' };
    }
  }

  const catalog = listCatalogMovies();
  return {
    movies: catalog.filter((m) => m.trending).slice(0, 8),
    source: 'catalog',
  };
}

export async function searchMovies(filters: {
  query?: string;
  genre?: string;
  year?: string;
}): Promise<{ movies: MovieRecord[]; source: 'tmdb' | 'catalog' }> {
  const catalog = listCatalogMovies();
  const localMatches = filterCatalogMovies(catalog, filters);

  if (isTmdbConfigured() && filters.query?.trim()) {
    const data = await fetchTmdbJson<{ results?: TmdbMovieSummary[] }>('/search/movie', {
      query: filters.query.trim(),
      include_adult: 'false',
    });
    const remote = (data?.results ?? [])
      .filter((m) => !m.original_language || m.original_language === 'en')
      .slice(0, 12)
      .map(mapTmdbSummary);

    if (remote.length > 0) {
      const mergedMap = new Map<number, MovieRecord>();
      for (const m of localMatches) mergedMap.set(m.id, m);
      for (const r of remote) {
        if (!mergedMap.has(r.id)) mergedMap.set(r.id, r);
      }
      return { movies: Array.from(mergedMap.values()), source: 'tmdb' };
    }
  }

  return { movies: localMatches, source: 'catalog' };
}

export async function getMovieDetails(movieId: number): Promise<MovieRecord | null> {
  const local = getCatalogMovieById(movieId);
  if (local) return local;

  if (!isTmdbConfigured()) return null;

  interface TmdbDetail {
    id: number;
    title: string;
    release_date?: string;
    genres?: Array<{ name: string }>;
    vote_average?: number;
    runtime?: number;
    tagline?: string;
    overview?: string;
    poster_path?: string | null;
    credits?: {
      cast?: Array<{ name: string }>;
      crew?: Array<{ name: string; job: string }>;
    };
  }

  const detail = await fetchTmdbJson<TmdbDetail>(`/movie/${movieId}`, {
    append_to_response: 'credits',
  });
  if (!detail) return null;

  const directors = (detail.credits?.crew ?? [])
    .filter((c) => c.job === 'Director')
    .map((c) => c.name);
  const cast = (detail.credits?.cast ?? []).slice(0, 5).map((c) => c.name);
  const releaseDate = detail.release_date || '2024-01-01';

  return {
    id: detail.id,
    tmdbId: detail.id,
    title: detail.title,
    year: Number(releaseDate.slice(0, 4)) || 2024,
    releaseDate,
    genres: (detail.genres ?? []).map((g) => g.name).slice(0, 3),
    director: directors.length > 0 ? directors.join(' & ') : 'Unknown Director',
    cast,
    rating: Math.round((detail.vote_average ?? 7.0) * 10) / 10,
    runtimeMinutes: detail.runtime || 120,
    tagline: detail.tagline || '',
    overview: detail.overview || 'Overview unavailable.',
    endingExplanation: 'Ask CineMind AI for a spoiler-protected ending explanation of this film.',
    posterUrl: detail.poster_path ? `${TMDB_IMAGE_BASE}${detail.poster_path}` : null,
    accentFrom: '#111827',
    accentTo: '#4c1d95',
    source: 'tmdb',
  };
}
