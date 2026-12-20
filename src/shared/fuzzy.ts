import type { MovieRecord, SpellingCorrection } from './types';

const COMMON_TERM_TYPOS: Record<string, string> = {
  recomand: 'recommend',
  reccomend: 'recommend',
  reccommend: 'recommend',
  recomend: 'recommend',
  sugest: 'suggest',
  suspence: 'suspense',
  scifi: 'sci-fi',
  siifi: 'sci-fi',
  movi: 'movie',
  moveis: 'movies',
  moives: 'movies',
  direcotr: 'director',
  directer: 'director',
  acter: 'actor',
  endng: 'ending',
  explan: 'explain',
  explian: 'explain',
  thrilers: 'thrillers',
  thriler: 'thriller',
  mystry: 'mystery',
  horor: 'horror',
  comdey: 'comedy',
  favrit: 'favorite',
  favorte: 'favorite',
  charcters: 'characters',
  charecters: 'characters',
};

const STOP_WORDS = new Set([
  'tell', 'me', 'about', 'the', 'movie', 'film', 'who', 'acted', 'in', 'is',
  'was', 'did', 'direct', 'directed', 'director', 'of', 'what', 'other',
  'movies', 'recommend', 'suggest', 'a', 'an', 'and', 'or', 'for', 'with',
  'please', 'can', 'you', 'explain', 'ending', 'plot', 'cast', 'rating',
  'compare', 'vs', 'versus', 'best', 'good', 'like', 'love', 'watch', 'to',
  'some', 'any', 'that', 'this', 'from', 'by', 'on', 'at', 'as', 'are', 'be',
  'have', 'has', 'had', 'my', 'favorite', 'favourite', 'i', 'it', 'its',
  'he', 'she', 'they', 'his', 'her', 'their', 'about', 'give', 'find',
  'search', 'show', 'story', 'science', 'fiction', 'suspense', 'thriller',
  'action', 'drama', 'horror', 'mystery', 'adventure', 'comedy', 'history',
  'crime', 'music', 'similar', 'made', 'released', 'year',
]);

export function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9\s:]/g, ' ')
    .replace(/:/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function damerauLevenshtein(a: string, b: string): number {
  const s = a.toLowerCase();
  const t = b.toLowerCase();
  const m = s.length;
  const n = t.length;
  if (m === 0) return n;
  if (n === 0) return m;

  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = s[i - 1] === t[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost
      );
      if (i > 1 && j > 1 && s[i - 1] === t[j - 2] && s[i - 2] === t[j - 1]) {
        dp[i][j] = Math.min(dp[i][j], dp[i - 2][j - 2] + 1);
      }
    }
  }
  return dp[m][n];
}

export function ratioSimilarity(a: string, b: string): number {
  const na = normalizeText(a);
  const nb = normalizeText(b);
  if (!na && !nb) return 100;
  if (!na || !nb) return 0;
  if (na === nb) return 100;

  const dist = damerauLevenshtein(na, nb);
  const maxLen = Math.max(na.length, nb.length);
  return Math.round(((maxLen - dist) / maxLen) * 100);
}

export function tokenSortRatio(a: string, b: string): number {
  const sortedA = normalizeText(a).split(' ').filter(Boolean).sort().join(' ');
  const sortedB = normalizeText(b).split(' ').filter(Boolean).sort().join(' ');
  return ratioSimilarity(sortedA, sortedB);
}

export function bestFuzzyScore(query: string, target: string): number {
  const nq = normalizeText(query);
  const nt = normalizeText(target);
  if (!nq || !nt) return 0;
  if (nq === nt) return 100;

  const direct = ratioSimilarity(nq, nt);
  const tokenSorted = tokenSortRatio(nq, nt);

  // Prefix / substring boost only when query covers a meaningful chunk
  let prefixBoost = 0;
  if (nt.includes(nq) && nq.length >= 4) {
    const coverage = nq.length / nt.length;
    prefixBoost = Math.round(70 + coverage * 28);
  }

  return Math.max(direct, tokenSorted, prefixBoost);
}

export interface FuzzyMovieMatch {
  movie: MovieRecord;
  score: number;
  matchedPhrase: string;
  exact: boolean;
}

export function correctCommonTerms(text: string): {
  correctedText: string;
  termCorrections: SpellingCorrection[];
} {
  const termCorrections: SpellingCorrection[] = [];
  const correctedText = text.replace(/\b[a-zA-Z]+\b/g, (word) => {
    const lower = word.toLowerCase();
    const replacement = COMMON_TERM_TYPOS[lower];
    if (replacement) {
      const preserved =
        word[0] === word[0].toUpperCase()
          ? replacement[0].toUpperCase() + replacement.slice(1)
          : replacement;
      termCorrections.push({
        original: word,
        corrected: replacement,
        confidence: 96,
        kind: 'term',
      });
      return preserved;
    }
    return word;
  });

  return { correctedText, termCorrections };
}

function buildCandidatePhrases(query: string): string[] {
  const tokens = normalizeText(query).split(' ').filter(Boolean);
  const phrases: string[] = [];

  for (let len = 1; len <= Math.min(4, tokens.length); len++) {
    for (let i = 0; i <= tokens.length - len; i++) {
      const slice = tokens.slice(i, i + len);
      // Skip phrases composed exclusively of stop words
      if (slice.every((t) => STOP_WORDS.has(t))) continue;
      // Trim leading/trailing stop words
      let start = 0;
      let end = slice.length - 1;
      while (start <= end && STOP_WORDS.has(slice[start])) start++;
      while (end >= start && STOP_WORDS.has(slice[end])) end--;
      if (start > end) continue;
      const trimmed = slice.slice(start, end + 1).join(' ');
      if (trimmed.length >= 4 && !phrases.includes(trimmed)) {
        phrases.push(trimmed);
      }
    }
  }
  return phrases;
}

export function matchMoviesInQuery(
  query: string,
  catalog: MovieRecord[],
  threshold = 72
): {
  matches: FuzzyMovieMatch[];
  ambiguous: boolean;
  corrections: SpellingCorrection[];
} {
  const normalizedQuery = normalizeText(query);
  const phrases = buildCandidatePhrases(query);
  const bestByMovie = new Map<number, FuzzyMovieMatch>();

  // 1. Check direct title containment first (exact hits)
  for (const movie of catalog) {
    const normTitle = normalizeText(movie.title);
    if (
      normTitle.length >= 4 &&
      new RegExp(`\\b${normTitle.replace(/\s+/g, '\\s+')}\\b`).test(normalizedQuery)
    ) {
      bestByMovie.set(movie.id, {
        movie,
        score: 100,
        matchedPhrase: movie.title,
        exact: true,
      });
    }
  }

  // 2. Fuzzy phrase matching against every movie title
  for (const movie of catalog) {
    if (bestByMovie.has(movie.id)) continue;

    let bestScore = 0;
    let bestPhrase = '';
    for (const phrase of phrases) {
      const score = bestFuzzyScore(phrase, movie.title);
      if (score > bestScore) {
        bestScore = score;
        bestPhrase = phrase;
      }
      // Also check base title before colon (e.g., "Avengers: Endgame" or "Dune: Part Two")
      if (movie.title.includes(':')) {
        const prefixTitle = movie.title.split(':')[0].trim();
        const prefixScore = bestFuzzyScore(phrase, prefixTitle);
        if (prefixScore >= 80 && prefixScore - 6 > bestScore) {
          bestScore = prefixScore - 6;
          bestPhrase = phrase;
        }
      }
    }

    if (bestScore >= threshold) {
      bestByMovie.set(movie.id, {
        movie,
        score: bestScore,
        matchedPhrase: bestPhrase,
        exact: normalizeText(bestPhrase) === normalizeText(movie.title),
      });
    }
  }

  const matches = Array.from(bestByMovie.values()).sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return b.movie.rating - a.movie.rating;
  });

  // Detect ambiguity: e.g. "Avatar" matches both Avatar & Avatar: The Way of Water closely,
  // or two fuzzy hits sit within 6 points of each other with non-exact scores.
  let ambiguous = false;
  if (matches.length >= 2) {
    const first = matches[0];
    const second = matches[1];
    const sharedPrefix =
      first.movie.title.toLowerCase().includes(second.movie.title.toLowerCase()) ||
      second.movie.title.toLowerCase().includes(first.movie.title.toLowerCase());
    if (!first.exact && first.score - second.score <= 6) {
      ambiguous = true;
    } else if (
      sharedPrefix &&
      first.matchedPhrase.toLowerCase() === normalizeText(first.movie.title.split(':')[0]) &&
      !normalizedQuery.includes('part two') &&
      !normalizedQuery.includes('way of water')
    ) {
      ambiguous = true;
    }
  }

  const corrections: SpellingCorrection[] = [];
  if (matches.length > 0 && !matches[0].exact) {
    const top = matches[0];
    corrections.push({
      original: top.matchedPhrase,
      corrected: top.movie.title,
      confidence: top.score,
      kind: 'movie',
      ambiguousCandidates: ambiguous
        ? matches.slice(0, 3).map((m) => ({
            id: m.movie.id,
            title: m.movie.title,
            year: m.movie.year,
            score: m.score,
          }))
        : undefined,
    });
  } else if (matches.length > 0 && ambiguous) {
    const top = matches[0];
    corrections.push({
      original: top.matchedPhrase,
      corrected: top.movie.title,
      confidence: top.score,
      kind: 'movie',
      ambiguousCandidates: matches.slice(0, 3).map((m) => ({
        id: m.movie.id,
        title: m.movie.title,
        year: m.movie.year,
        score: m.score,
      })),
    });
  }

  return { matches, ambiguous, corrections };
}

export function matchPersonInQuery(
  query: string,
  catalog: MovieRecord[],
  threshold = 78
): { name: string; kind: 'director' | 'actor'; score: number; original: string } | null {
  const people: Array<{ name: string; kind: 'director' | 'actor' }> = [];
  const seen = new Set<string>();

  for (const movie of catalog) {
    for (const dir of movie.director.split('&').map((d) => d.trim())) {
      if (!seen.has(dir.toLowerCase())) {
        seen.add(dir.toLowerCase());
        people.push({ name: dir, kind: 'director' });
      }
    }
    for (const actor of movie.cast) {
      if (!seen.has(actor.toLowerCase())) {
        seen.add(actor.toLowerCase());
        people.push({ name: actor, kind: 'actor' });
      }
    }
  }

  const phrases = buildCandidatePhrases(query);
  let best: { name: string; kind: 'director' | 'actor'; score: number; original: string } | null = null;

  for (const person of people) {
    const nameLower = normalizeText(person.name);
    for (const phrase of phrases) {
      if (phrase.split(' ').length < 2) continue;
      const score = ratioSimilarity(phrase, nameLower);
      if (score >= threshold && (!best || score > best.score)) {
        best = { name: person.name, kind: person.kind, score, original: phrase };
      }
    }
  }
  return best;
}

export function filterCatalogMovies(
  movies: MovieRecord[],
  filters: { query?: string; genre?: string; year?: string }
): MovieRecord[] {
  const q = (filters.query ?? '').trim();
  const genre = (filters.genre ?? '').trim().toLowerCase();
  const year = (filters.year ?? '').trim();

  return movies.filter((movie) => {
    if (genre && genre !== 'all') {
      const hasGenre = movie.genres.some((g) => g.toLowerCase() === genre);
      if (!hasGenre) return false;
    }
    if (year && year !== 'all') {
      if (String(movie.year) !== year) return false;
    }
    if (q) {
      const nq = normalizeText(q);
      const hay = normalizeText(
        `${movie.title} ${movie.director} ${movie.cast.join(' ')} ${movie.genres.join(' ')} ${movie.year}`
      );
      if (hay.includes(nq)) return true;
      return bestFuzzyScore(nq, movie.title) >= 68 || bestFuzzyScore(nq, movie.director) >= 74;
    }
    return true;
  });
}

export function detectSpoilerIntent(message: string): boolean {
  const lower = message.toLowerCase();
  return /\b(ending|end|twist|explain the end|what happened to|final scene|dies|killed|alive|spoiler|secret)\b/.test(
    lower
  );
}
