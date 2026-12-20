import { DatabaseSync } from 'node:sqlite';
import crypto from 'node:crypto';
import path from 'node:path';
import { CURATED_ENGLISH_MOVIES } from '../../src/shared/movieCatalog';
import type {
  ChatMessage,
  ConversationSummary,
  MemoryCategory,
  MemoryItem,
  MovieRecord,
  SpellingCorrection,
  UserProfile,
} from '../../src/shared/types';

const DB_PATH = path.resolve(process.env.DATABASE_PATH || './cinemind.db');

let dbInstance: DatabaseSync | null = null;

export function getDb(): DatabaseSync {
  if (dbInstance) return dbInstance;

  const db = new DatabaseSync(DB_PATH);
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec('PRAGMA journal_mode = WAL;');

  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      spoiler_warnings INTEGER NOT NULL DEFAULT 1,
      response_style TEXT NOT NULL DEFAULT 'detailed',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS conversations (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      title TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS messages (
      id TEXT PRIMARY KEY,
      conversation_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('user', 'assistant')),
      content TEXT NOT NULL,
      metadata_json TEXT,
      created_at TEXT NOT NULL,
      FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS memories (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      category TEXT NOT NULL CHECK(category IN ('genre', 'actor', 'director', 'movie', 'preference')),
      key TEXT NOT NULL,
      value TEXT NOT NULL,
      source_message TEXT,
      created_at TEXT NOT NULL,
      UNIQUE(user_id, category, key),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS movies (
      id INTEGER PRIMARY KEY,
      tmdb_id INTEGER,
      title TEXT NOT NULL,
      year INTEGER NOT NULL,
      release_date TEXT NOT NULL,
      genres_json TEXT NOT NULL,
      director TEXT NOT NULL,
      cast_json TEXT NOT NULL,
      rating REAL NOT NULL,
      runtime_minutes INTEGER NOT NULL,
      tagline TEXT NOT NULL,
      overview TEXT NOT NULL,
      ending_explanation TEXT NOT NULL,
      poster_url TEXT,
      accent_from TEXT NOT NULL,
      accent_to TEXT NOT NULL,
      trending INTEGER NOT NULL DEFAULT 0
    );

    CREATE INDEX IF NOT EXISTS idx_conversations_user ON conversations(user_id, updated_at DESC);
    CREATE INDEX IF NOT EXISTS idx_messages_conv ON messages(conversation_id, created_at ASC);
    CREATE INDEX IF NOT EXISTS idx_memories_user ON memories(user_id, created_at DESC);
  `);

  // Seed default user profile if missing
  const existingDefault = db
    .prepare('SELECT id FROM users WHERE id = ?')
    .get('default-member') as { id: string } | undefined;

  if (!existingDefault) {
    db.prepare(
      'INSERT INTO users (id, name, spoiler_warnings, response_style, created_at) VALUES (?, ?, ?, ?, ?)'
    ).run('default-member', 'Primary Profile', 1, 'detailed', new Date().toISOString());
  }

  // Upsert curated English movies catalog
  const upsertMovie = db.prepare(`
    INSERT INTO movies (
      id, tmdb_id, title, year, release_date, genres_json, director, cast_json,
      rating, runtime_minutes, tagline, overview, ending_explanation,
      poster_url, accent_from, accent_to, trending
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      poster_url = excluded.poster_url,
      trending = excluded.trending,
      overview = excluded.overview,
      ending_explanation = excluded.ending_explanation
  `);

  for (const m of CURATED_ENGLISH_MOVIES) {
    upsertMovie.run(
      m.id,
      m.tmdbId ?? m.id,
      m.title,
      m.year,
      m.releaseDate,
      JSON.stringify(m.genres),
      m.director,
      JSON.stringify(m.cast),
      m.rating,
      m.runtimeMinutes,
      m.tagline,
      m.overview,
      m.endingExplanation,
      m.posterUrl,
      m.accentFrom,
      m.accentTo,
      m.trending ? 1 : 0
    );
  }

  dbInstance = db;
  return db;
}

function mapUserRow(row: Record<string, unknown>): UserProfile {
  return {
    id: String(row.id),
    name: String(row.name),
    spoilerWarnings: Boolean(row.spoiler_warnings),
    responseStyle: (String(row.response_style) as UserProfile['responseStyle']) || 'detailed',
    createdAt: String(row.created_at),
  };
}

function mapMovieRow(row: Record<string, unknown>): MovieRecord {
  return {
    id: Number(row.id),
    tmdbId: row.tmdb_id ? Number(row.tmdb_id) : undefined,
    title: String(row.title),
    year: Number(row.year),
    releaseDate: String(row.release_date),
    genres: JSON.parse(String(row.genres_json)) as string[],
    director: String(row.director),
    cast: JSON.parse(String(row.cast_json)) as string[],
    rating: Number(row.rating),
    runtimeMinutes: Number(row.runtime_minutes),
    tagline: String(row.tagline),
    overview: String(row.overview),
    endingExplanation: String(row.ending_explanation),
    posterUrl: row.poster_url ? String(row.poster_url) : null,
    accentFrom: String(row.accent_from),
    accentTo: String(row.accent_to),
    trending: Boolean(row.trending),
    source: 'catalog',
  };
}

export function listUsers(): UserProfile[] {
  const rows = getDb()
    .prepare('SELECT id, name, spoiler_warnings, response_style, created_at FROM users ORDER BY created_at ASC')
    .all() as Record<string, unknown>[];
  return rows.map(mapUserRow);
}

export function getUserById(userId: string): UserProfile | null {
  const row = getDb()
    .prepare('SELECT id, name, spoiler_warnings, response_style, created_at FROM users WHERE id = ?')
    .get(userId) as Record<string, unknown> | undefined;
  return row ? mapUserRow(row) : null;
}

export function createUser(name: string): UserProfile {
  const id = `profile-${crypto.randomUUID().slice(0, 8)}`;
  const now = new Date().toISOString();
  getDb()
    .prepare(
      'INSERT INTO users (id, name, spoiler_warnings, response_style, created_at) VALUES (?, ?, 1, ?, ?)'
    )
    .run(id, name.trim(), 'detailed', now);
  return {
    id,
    name: name.trim(),
    spoilerWarnings: true,
    responseStyle: 'detailed',
    createdAt: now,
  };
}

export function updateUserSettings(
  userId: string,
  updates: { name?: string; spoilerWarnings?: boolean; responseStyle?: UserProfile['responseStyle'] }
): UserProfile | null {
  const existing = getUserById(userId);
  if (!existing) return null;
  const nextName = updates.name?.trim() || existing.name;
  const nextSpoiler = updates.spoilerWarnings ?? existing.spoilerWarnings;
  const nextStyle = updates.responseStyle ?? existing.responseStyle;

  getDb()
    .prepare('UPDATE users SET name = ?, spoiler_warnings = ?, response_style = ? WHERE id = ?')
    .run(nextName, nextSpoiler ? 1 : 0, nextStyle, userId);

  return getUserById(userId);
}

export function listCatalogMovies(): MovieRecord[] {
  const rows = getDb()
    .prepare(
      'SELECT * FROM movies ORDER BY CASE WHEN poster_url IS NOT NULL THEN 0 ELSE 1 END, trending DESC, rating DESC, year DESC'
    )
    .all() as Record<string, unknown>[];
  return rows.map(mapMovieRow);
}

export function getCatalogMovieById(movieId: number): MovieRecord | null {
  const row = getDb()
    .prepare('SELECT * FROM movies WHERE id = ?')
    .get(movieId) as Record<string, unknown> | undefined;
  return row ? mapMovieRow(row) : null;
}

export function listConversationsForUser(userId: string): ConversationSummary[] {
  const rows = getDb()
    .prepare(`
      SELECT
        c.id, c.user_id, c.title, c.created_at, c.updated_at,
        COUNT(m.id) AS message_count,
        (
          SELECT content FROM messages m2
          WHERE m2.conversation_id = c.id AND m2.user_id = c.user_id
          ORDER BY m2.created_at DESC LIMIT 1
        ) AS preview
      FROM conversations c
      LEFT JOIN messages m ON m.conversation_id = c.id AND m.user_id = c.user_id
      WHERE c.user_id = ?
      GROUP BY c.id
      ORDER BY c.updated_at DESC
    `)
    .all(userId) as Record<string, unknown>[];

  return rows.map((row) => ({
    id: String(row.id),
    userId: String(row.user_id),
    title: String(row.title),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
    messageCount: Number(row.message_count ?? 0),
    preview: row.preview ? String(row.preview).slice(0, 90) : 'New cinema conversation',
  }));
}

export function getConversationForUser(userId: string, conversationId: string): ConversationSummary | null {
  const all = listConversationsForUser(userId);
  return all.find((c) => c.id === conversationId) ?? null;
}

export function createConversation(userId: string, title = 'New Conversation'): ConversationSummary {
  const id = `conv-${crypto.randomUUID()}`;
  const now = new Date().toISOString();
  getDb()
    .prepare('INSERT INTO conversations (id, user_id, title, created_at, updated_at) VALUES (?, ?, ?, ?, ?)')
    .run(id, userId, title.slice(0, 80), now, now);
  return {
    id,
    userId,
    title: title.slice(0, 80),
    createdAt: now,
    updatedAt: now,
    messageCount: 0,
    preview: 'New cinema conversation',
  };
}

export function renameConversation(userId: string, conversationId: string, title: string): void {
  getDb()
    .prepare('UPDATE conversations SET title = ?, updated_at = ? WHERE id = ? AND user_id = ?')
    .run(title.slice(0, 80), new Date().toISOString(), conversationId, userId);
}

export function deleteConversation(userId: string, conversationId: string): boolean {
  const info = getDb()
    .prepare('DELETE FROM conversations WHERE id = ? AND user_id = ?')
    .run(conversationId, userId);
  return Number(info.changes) > 0;
}

export function clearMessagesInConversation(userId: string, conversationId: string): boolean {
  const owned = getDb()
    .prepare('SELECT id FROM conversations WHERE id = ? AND user_id = ?')
    .get(conversationId, userId);
  if (!owned) return false;

  getDb()
    .prepare('DELETE FROM messages WHERE conversation_id = ? AND user_id = ?')
    .run(conversationId, userId);
  getDb()
    .prepare('UPDATE conversations SET updated_at = ? WHERE id = ? AND user_id = ?')
    .run(new Date().toISOString(), conversationId, userId);
  return true;
}

export function getMessagesForConversation(userId: string, conversationId: string): ChatMessage[] {
  const rows = getDb()
    .prepare(`
      SELECT id, conversation_id, role, content, metadata_json, created_at
      FROM messages
      WHERE conversation_id = ? AND user_id = ?
      ORDER BY created_at ASC
    `)
    .all(conversationId, userId) as Record<string, unknown>[];

  return rows.map((row) => {
    const metadata = row.metadata_json
      ? (JSON.parse(String(row.metadata_json)) as {
          corrections?: SpellingCorrection[];
          movies?: MovieRecord[];
          spoilerProtected?: boolean;
          spoilerSummary?: string;
          savedMemories?: MemoryItem[];
          clarificationOptions?: Array<{ title: string; year: number }>;
        })
      : {};
    return {
      id: String(row.id),
      conversationId: String(row.conversation_id),
      role: row.role as 'user' | 'assistant',
      content: String(row.content),
      createdAt: String(row.created_at),
      ...metadata,
    };
  });
}

export function appendMessage(params: {
  userId: string;
  conversationId: string;
  role: 'user' | 'assistant';
  content: string;
  metadata?: Record<string, unknown>;
}): ChatMessage {
  const id = `msg-${crypto.randomUUID()}`;
  const now = new Date().toISOString();
  const metadataJson = params.metadata ? JSON.stringify(params.metadata) : null;

  getDb()
    .prepare(
      'INSERT INTO messages (id, conversation_id, user_id, role, content, metadata_json, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
    )
    .run(id, params.conversationId, params.userId, params.role, params.content, metadataJson, now);

  getDb()
    .prepare('UPDATE conversations SET updated_at = ? WHERE id = ? AND user_id = ?')
    .run(now, params.conversationId, params.userId);

  return {
    id,
    conversationId: params.conversationId,
    role: params.role,
    content: params.content,
    createdAt: now,
    ...(params.metadata as Omit<ChatMessage, 'id' | 'conversationId' | 'role' | 'content' | 'createdAt'>),
  };
}

export function listMemoriesForUser(userId: string): MemoryItem[] {
  const rows = getDb()
    .prepare(
      'SELECT id, user_id, category, key, value, source_message, created_at FROM memories WHERE user_id = ? ORDER BY created_at DESC'
    )
    .all(userId) as Record<string, unknown>[];

  return rows.map((row) => ({
    id: String(row.id),
    userId: String(row.user_id),
    category: row.category as MemoryCategory,
    key: String(row.key),
    value: String(row.value),
    sourceMessage: row.source_message ? String(row.source_message) : undefined,
    createdAt: String(row.created_at),
  }));
}

export function upsertMemory(params: {
  userId: string;
  category: MemoryCategory;
  key: string;
  value: string;
  sourceMessage?: string;
}): MemoryItem {
  const normalizedKey = params.key.trim().toLowerCase().slice(0, 80);
  const now = new Date().toISOString();
  const existing = getDb()
    .prepare('SELECT id FROM memories WHERE user_id = ? AND category = ? AND key = ?')
    .get(params.userId, params.category, normalizedKey) as { id: string } | undefined;

  if (existing) {
    getDb()
      .prepare('UPDATE memories SET value = ?, source_message = ?, created_at = ? WHERE id = ? AND user_id = ?')
      .run(params.value.trim(), params.sourceMessage ?? null, now, existing.id, params.userId);
    return {
      id: existing.id,
      userId: params.userId,
      category: params.category,
      key: normalizedKey,
      value: params.value.trim(),
      sourceMessage: params.sourceMessage,
      createdAt: now,
    };
  }

  const id = `mem-${crypto.randomUUID().slice(0, 10)}`;
  getDb()
    .prepare(
      'INSERT INTO memories (id, user_id, category, key, value, source_message, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
    )
    .run(id, params.userId, params.category, normalizedKey, params.value.trim(), params.sourceMessage ?? null, now);

  return {
    id,
    userId: params.userId,
    category: params.category,
    key: normalizedKey,
    value: params.value.trim(),
    sourceMessage: params.sourceMessage,
    createdAt: now,
  };
}

export function deleteMemoryForUser(userId: string, memoryId: string): boolean {
  const info = getDb()
    .prepare('DELETE FROM memories WHERE id = ? AND user_id = ?')
    .run(memoryId, userId);
  return Number(info.changes) > 0;
}

export function clearMemoriesForUser(userId: string): number {
  const info = getDb().prepare('DELETE FROM memories WHERE user_id = ?').run(userId);
  return Number(info.changes);
}
