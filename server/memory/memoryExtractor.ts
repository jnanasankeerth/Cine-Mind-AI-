import { normalizeText, ratioSimilarity } from '../../src/shared/fuzzy';
import type { MemoryCategory, MemoryItem, MovieRecord } from '../../src/shared/types';
import { upsertMemory } from '../database/db';

const GENRE_KEYWORDS: Array<{ pattern: RegExp; label: string }> = [
  { pattern: /\b(sci[-\s]?fi|science fiction)\b/i, label: 'Science Fiction' },
  { pattern: /\b(thriller|suspense|suspence)\b/i, label: 'Thriller' },
  { pattern: /\b(mystery|mystry)\b/i, label: 'Mystery' },
  { pattern: /\b(horror|horor)\b/i, label: 'Horror' },
  { pattern: /\b(drama)\b/i, label: 'Drama' },
  { pattern: /\b(action)\b/i, label: 'Action' },
  { pattern: /\b(comedy|comdey)\b/i, label: 'Comedy' },
  { pattern: /\b(crime)\b/i, label: 'Crime' },
  { pattern: /\b(adventure)\b/i, label: 'Adventure' },
  { pattern: /\b(history|historical|biopic)\b/i, label: 'History' },
  { pattern: /\b(music|musical)\b/i, label: 'Music' },
];

const PREFERENCE_SIGNAL = /\b(i like|i love|i enjoy|i prefer|my favorite|my favourite|i really like|i am a fan of|i'm a fan of|big fan of)\b/i;
const WATCHED_SIGNAL = /\b(i watched|i saw|i just finished|i already watched|already seen)\b/i;

export function extractAndSaveMemories(params: {
  userId: string;
  message: string;
  catalog: MovieRecord[];
}): MemoryItem[] {
  const { userId, message, catalog } = params;
  const saved: MemoryItem[] = [];

  const isPreference = PREFERENCE_SIGNAL.test(message);
  const isWatched = WATCHED_SIGNAL.test(message);

  if (!isPreference && !isWatched) {
    return saved;
  }

  // 1. Extract favorite genres
  if (isPreference) {
    for (const entry of GENRE_KEYWORDS) {
      if (entry.pattern.test(message)) {
        saved.push(
          upsertMemory({
            userId,
            category: 'genre',
            key: entry.label,
            value: `Enjoys ${entry.label} movies`,
            sourceMessage: message.slice(0, 140),
          })
        );
      }
    }
  }

  // 2. Extract favorite directors & actors mentioned in preference statements
  if (isPreference) {
    const normalized = normalizeText(message);
    const directors = new Set<string>();
    const actors = new Set<string>();
    for (const m of catalog) {
      for (const d of m.director.split('&').map((x) => x.trim())) directors.add(d);
      for (const a of m.cast) actors.add(a);
    }

    for (const director of directors) {
      const nd = normalizeText(director);
      if (nd.length >= 6 && (normalized.includes(nd) || ratioSimilarity(normalized, nd) >= 88)) {
        saved.push(
          upsertMemory({
            userId,
            category: 'director',
            key: director,
            value: `Fan of director ${director}`,
            sourceMessage: message.slice(0, 140),
          })
        );
      }
    }

    for (const actor of actors) {
      const na = normalizeText(actor);
      if (na.length >= 6 && normalized.includes(na)) {
        saved.push(
          upsertMemory({
            userId,
            category: 'actor',
            key: actor,
            value: `Favorite actor: ${actor}`,
            sourceMessage: message.slice(0, 140),
          })
        );
      }
    }
  }

  // 3. Extract watched or beloved movies
  const normalizedMsg = normalizeText(message);
  for (const movie of catalog) {
    const nt = normalizeText(movie.title);
    if (nt.length >= 4 && new RegExp(`\\b${nt.replace(/\s+/g, '\\s+')}\\b`).test(normalizedMsg)) {
      const category: MemoryCategory = 'movie';
      const label = isWatched
        ? `Already watched ${movie.title} (${movie.year})`
        : `Loves ${movie.title} (${movie.year})`;
      saved.push(
        upsertMemory({
          userId,
          category,
          key: movie.title,
          value: label,
          sourceMessage: message.slice(0, 140),
        })
      );
    }
  }

  return saved;
}

export function retrieveRelevantMemories(memories: MemoryItem[], query: string): MemoryItem[] {
  if (memories.length === 0) return [];
  const lower = query.toLowerCase();

  // Prioritize memories matching the query or always include genre/director preferences for recommendations
  const isRecommendation = /\b(recommend|suggest|what should i watch|watch next|movies for me|recomand|recomend)\b/i.test(
    lower
  );

  const scored = memories.map((mem) => {
    let score = 1;
    if (lower.includes(mem.key.toLowerCase())) score += 10;
    if (isRecommendation && (mem.category === 'genre' || mem.category === 'director' || mem.category === 'actor')) {
      score += 6;
    }
    if (isRecommendation && mem.category === 'movie') {
      score += 3;
    }
    return { mem, score };
  });

  return scored
    .sort((a, b) => b.score - a.score)
    .slice(0, 8)
    .map((x) => x.mem);
}
