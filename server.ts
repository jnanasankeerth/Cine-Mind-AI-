import 'dotenv/config';
import express, { type Request, type Response, type NextFunction } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import {
  GEMINI_MODEL,
  generateAiQuizQuestions,
  isLlmConfigured,
  prepareAndStreamCineMindPipeline,
  runCineMindPipeline,
} from './server/ai/langchainPipeline';
import {
  appendMessage,
  clearMemoriesForUser,
  clearMessagesInConversation,
  createConversation,
  createUser,
  deleteConversation,
  deleteMemoryForUser,
  getConversationForUser,
  getDb,
  getMessagesForConversation,
  getUserById,
  listCatalogMovies,
  listConversationsForUser,
  listMemoriesForUser,
  listUsers,
  renameConversation,
  updateUserSettings,
  upsertMemory,
} from './server/database/db';
import { extractAndSaveMemories } from './server/memory/memoryExtractor';
import {
  getMovieDetails,
  getTrendingEnglishMovies,
  isTmdbConfigured,
  searchMovies,
} from './server/services/movieService';
import type { MemoryCategory, UserProfile } from './src/shared/types';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production' || process.argv.includes('--prod');

// Initialize SQLite schema & curated English movies catalog
getDb();

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '1mb' }));

// Lightweight security headers compatible with AI Studio iframe preview
app.use((_req: Request, res: Response, next: NextFunction) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

// Simple per-IP in-memory rate limiter for /api/chat
const chatRateMap = new Map<string, number[]>();
function checkChatRateLimit(ip: string): boolean {
  const now = Date.now();
  const windowMs = 60_000;
  const maxRequests = 30;
  const hits = (chatRateMap.get(ip) ?? []).filter((t) => now - t < windowMs);
  if (hits.length >= maxRequests) return false;
  hits.push(now);
  chatRateMap.set(ip, hits);
  return true;
}

function resolveUser(req: Request, res: Response): UserProfile | null {
  const rawHeader = req.headers['x-user-id'];
  const userId = typeof rawHeader === 'string' && rawHeader.trim() ? rawHeader.trim() : 'default-member';
  if (!/^[a-zA-Z0-9_-]{3,40}$/.test(userId)) {
    res.status(400).json({ error: 'Invalid user profile identifier.' });
    return null;
  }
  const user = getUserById(userId);
  if (!user) {
    res.status(404).json({ error: 'Selected user profile does not exist.' });
    return null;
  }
  return user;
}

// Validation schemas
const createProfileSchema = z.object({
  name: z.string().trim().min(2).max(40),
});

const updateSettingsSchema = z.object({
  name: z.string().trim().min(2).max(40).optional(),
  spoilerWarnings: z.boolean().optional(),
  responseStyle: z.enum(['concise', 'detailed', 'critic']).optional(),
});

const createConversationSchema = z.object({
  title: z.string().trim().min(1).max(80).optional(),
});

const chatBodySchema = z.object({
  conversationId: z.string().trim().min(1).max(80).optional(),
  message: z.string().trim().min(1).max(2000),
});

const createMemorySchema = z.object({
  category: z.enum(['genre', 'actor', 'director', 'movie', 'preference']),
  key: z.string().trim().min(1).max(80),
  value: z.string().trim().min(1).max(240),
});

const quizRequestSchema = z.object({
  topic: z.string().trim().min(2).max(100),
  difficulty: z.enum(['easy', 'medium', 'hard']).default('medium'),
  count: z.number().int().min(3).max(10).default(5),
});

// --- Status / Capabilities (never exposes keys) ---
app.get('/api/status', (_req: Request, res: Response) => {
  res.json({
    llmConfigured: isLlmConfigured(),
    llmModel: GEMINI_MODEL,
    tmdbConfigured: isTmdbConfigured(),
    database: 'SQLite (persistent local DB)',
    framework: 'LangChain + Gemini Interactions API',
  });
});

// --- User Profile Management (Strict isolation) ---
app.get('/api/profiles', (_req: Request, res: Response) => {
  res.json({ profiles: listUsers() });
});

app.post('/api/profiles', (req: Request, res: Response) => {
  const parsed = createProfileSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Profile name must be between 2 and 40 characters.' });
    return;
  }
  const profile = createUser(parsed.data.name);
  res.status(201).json({ profile });
});

app.patch('/api/profiles/me', (req: Request, res: Response) => {
  const user = resolveUser(req, res);
  if (!user) return;
  const parsed = updateSettingsSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid settings payload.' });
    return;
  }
  const updated = updateUserSettings(user.id, parsed.data);
  res.json({ profile: updated });
});

// --- Movies API (TMDB Proxy + Curated SQLite English Catalog) ---
app.get('/api/movies/trending', async (_req: Request, res: Response) => {
  try {
    const result = await getTrendingEnglishMovies();
    res.json(result);
  } catch {
    res.status(502).json({ error: 'Unable to load trending movies right now.' });
  }
});

app.get('/api/movies/search', async (req: Request, res: Response) => {
  try {
    const query = typeof req.query.q === 'string' ? req.query.q.slice(0, 120) : '';
    const genre = typeof req.query.genre === 'string' ? req.query.genre.slice(0, 40) : '';
    const year = typeof req.query.year === 'string' ? req.query.year.slice(0, 10) : '';
    const result = await searchMovies({ query, genre, year });
    res.json(result);
  } catch {
    res.status(502).json({ error: 'Unable to search movies right now.' });
  }
});

app.get('/api/movies/:id', async (req: Request, res: Response) => {
  const movieId = Number(req.params.id);
  if (!Number.isInteger(movieId) || movieId <= 0) {
    res.status(400).json({ error: 'Invalid movie ID.' });
    return;
  }
  try {
    const movie = await getMovieDetails(movieId);
    if (!movie) {
      res.status(404).json({ error: 'Movie not found.' });
      return;
    }
    res.json({ movie });
  } catch {
    res.status(502).json({ error: 'Unable to fetch movie details right now.' });
  }
});

// --- Conversations (Strictly scoped per user_id) ---
app.get('/api/conversations', (req: Request, res: Response) => {
  const user = resolveUser(req, res);
  if (!user) return;
  res.json({ conversations: listConversationsForUser(user.id) });
});

app.post('/api/conversations', (req: Request, res: Response) => {
  const user = resolveUser(req, res);
  if (!user) return;
  const parsed = createConversationSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid conversation title.' });
    return;
  }
  const conversation = createConversation(user.id, parsed.data.title || 'New Conversation');
  res.status(201).json({ conversation });
});

app.get('/api/conversations/:id/messages', (req: Request, res: Response) => {
  const user = resolveUser(req, res);
  if (!user) return;
  const convId = String(req.params.id);
  const conversation = getConversationForUser(user.id, convId);
  if (!conversation) {
    res.status(404).json({ error: 'Conversation not found for this profile.' });
    return;
  }
  const messages = getMessagesForConversation(user.id, convId);
  res.json({ conversation, messages });
});

app.delete('/api/conversations/:id', (req: Request, res: Response) => {
  const user = resolveUser(req, res);
  if (!user) return;
  const deleted = deleteConversation(user.id, String(req.params.id));
  if (!deleted) {
    res.status(404).json({ error: 'Conversation not found for this profile.' });
    return;
  }
  res.json({ ok: true });
});

app.post('/api/conversations/:id/clear', (req: Request, res: Response) => {
  const user = resolveUser(req, res);
  if (!user) return;
  const cleared = clearMessagesInConversation(user.id, String(req.params.id));
  if (!cleared) {
    res.status(404).json({ error: 'Conversation not found for this profile.' });
    return;
  }
  res.json({ ok: true });
});

// --- Long-Term Memories (Strictly scoped per user_id) ---
app.get('/api/memories', (req: Request, res: Response) => {
  const user = resolveUser(req, res);
  if (!user) return;
  res.json({ memories: listMemoriesForUser(user.id) });
});

app.post('/api/memories', (req: Request, res: Response) => {
  const user = resolveUser(req, res);
  if (!user) return;
  const parsed = createMemorySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please provide valid category, label, and preference text.' });
    return;
  }
  const memory = upsertMemory({
    userId: user.id,
    category: parsed.data.category as MemoryCategory,
    key: parsed.data.key,
    value: parsed.data.value,
    sourceMessage: 'Added manually in Memory Vault',
  });
  res.status(201).json({ memory });
});

app.delete('/api/memories/:id', (req: Request, res: Response) => {
  const user = resolveUser(req, res);
  if (!user) return;
  const deleted = deleteMemoryForUser(user.id, String(req.params.id));
  if (!deleted) {
    res.status(404).json({ error: 'Memory not found for this profile.' });
    return;
  }
  res.json({ ok: true });
});

app.delete('/api/memories', (req: Request, res: Response) => {
  const user = resolveUser(req, res);
  if (!user) return;
  const removedCount = clearMemoriesForUser(user.id);
  res.json({ ok: true, removedCount });
});

// --- Chat Endpoint (LangChain + Spelling Correction + Memory + Gemini Interactions API) ---
app.post('/api/chat', async (req: Request, res: Response) => {
  const user = resolveUser(req, res);
  if (!user) return;

  if (!checkChatRateLimit(req.ip || 'local')) {
    res.status(429).json({ error: 'Too many messages sent. Please wait a moment and try again.' });
    return;
  }

  const parsed = chatBodySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please enter a message between 1 and 2000 characters.' });
    return;
  }

  if (!isLlmConfigured()) {
    res.status(503).json({
      error: 'The AI service is not configured yet. Please check GEMINI_API_KEY in Settings > Secrets.',
    });
    return;
  }

  const { message } = parsed.data;
  let conversation = parsed.data.conversationId
    ? getConversationForUser(user.id, parsed.data.conversationId)
    : null;

  if (parsed.data.conversationId && !conversation) {
    res.status(404).json({ error: 'Conversation not found for this profile.' });
    return;
  }

  const isBrandNew = !conversation;
  if (!conversation) {
    const cleanTitle = message.length > 48 ? `${message.slice(0, 48).trim()}…` : message;
    conversation = createConversation(user.id, cleanTitle);
  }

  const history = getMessagesForConversation(user.id, conversation.id);
  const catalog = listCatalogMovies();
  const newMemories = extractAndSaveMemories({ userId: user.id, message, catalog });
  const allMemories = listMemoriesForUser(user.id);

  // Persist user message immediately inside isolated conversation
  const userMessage = appendMessage({
    userId: user.id,
    conversationId: conversation.id,
    role: 'user',
    content: message,
  });

  if (isBrandNew || history.length === 0) {
    const cleanTitle = message.length > 48 ? `${message.slice(0, 48).trim()}…` : message;
    renameConversation(user.id, conversation.id, cleanTitle);
  }

  try {
    const result = await runCineMindPipeline({
      user,
      userMessage: message,
      history,
      memories: allMemories,
      catalog,
    });

    const assistantMessage = appendMessage({
      userId: user.id,
      conversationId: conversation.id,
      role: 'assistant',
      content: result.replyText,
      metadata: {
        corrections: result.corrections,
        movies: result.matchedMovies,
        spoilerProtected: result.spoilerProtected,
        spoilerSummary: result.spoilerSummary,
        savedMemories: newMemories,
        clarificationOptions: result.clarificationOptions,
      },
    });

    const updatedConversation = getConversationForUser(user.id, conversation.id) ?? conversation;
    res.json({
      conversation: updatedConversation,
      userMessage,
      assistantMessage,
      corrections: result.corrections,
      newMemories,
    });
  } catch (error) {
    const errMsg = error instanceof Error ? error.message : String(error);
    if (errMsg.includes('API_KEY_INVALID') || errMsg.includes('PERMISSION_DENIED') || errMsg.includes('403')) {
      res.status(502).json({
        error: 'The AI service rejected the configured key. Please verify GEMINI_API_KEY in Settings > Secrets.',
      });
      return;
    }
    if (errMsg.includes('RESOURCE_EXHAUSTED') || errMsg.includes('429')) {
      res.status(429).json({
        error: 'The AI service rate limit was reached. Please wait briefly and try again.',
      });
      return;
    }
    res.status(502).json({
      error: 'CineMind AI could not generate a response right now. Please try again.',
    });
  }
});

// --- Streaming Chat Endpoint (SSE for fast time-to-first-token) ---
app.post('/api/chat/stream', async (req: Request, res: Response) => {
  const user = resolveUser(req, res);
  if (!user) return;

  if (!checkChatRateLimit(req.ip || 'local')) {
    res.status(429).json({ error: 'Too many messages sent. Please wait a moment and try again.' });
    return;
  }

  const parsed = chatBodySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please enter a message between 1 and 2000 characters.' });
    return;
  }

  if (!isLlmConfigured()) {
    res.status(503).json({
      error: 'The AI service is not configured yet. Please check GEMINI_API_KEY in Settings > Secrets.',
    });
    return;
  }

  const { message } = parsed.data;
  let conversation = parsed.data.conversationId
    ? getConversationForUser(user.id, parsed.data.conversationId)
    : null;

  if (parsed.data.conversationId && !conversation) {
    res.status(404).json({ error: 'Conversation not found for this profile.' });
    return;
  }

  const isBrandNew = !conversation;
  if (!conversation) {
    const cleanTitle = message.length > 48 ? `${message.slice(0, 48).trim()}…` : message;
    conversation = createConversation(user.id, cleanTitle);
  }

  const history = getMessagesForConversation(user.id, conversation.id);
  const catalog = listCatalogMovies();
  const newMemories = extractAndSaveMemories({ userId: user.id, message, catalog });
  const allMemories = listMemoriesForUser(user.id);

  const userMessage = appendMessage({
    userId: user.id,
    conversationId: conversation.id,
    role: 'user',
    content: message,
  });

  if (isBrandNew || history.length === 0) {
    const cleanTitle = message.length > 48 ? `${message.slice(0, 48).trim()}…` : message;
    renameConversation(user.id, conversation.id, cleanTitle);
  }

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  let clientClosed = false;
  res.on('close', () => {
    if (!res.writableEnded) {
      clientClosed = true;
    }
  });

  const writeEvent = (event: string, data: unknown) => {
    if (clientClosed || res.writableEnded) return;
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  };

  try {
    const { metadata, stream } = await prepareAndStreamCineMindPipeline({
      user,
      userMessage: message,
      history,
      memories: allMemories,
      catalog,
    });

    const initialConversation = getConversationForUser(user.id, conversation.id) ?? conversation;
    writeEvent('meta', {
      conversation: initialConversation,
      userMessage,
      corrections: metadata.corrections,
      matchedMovies: metadata.matchedMovies,
      spoilerProtected: metadata.spoilerProtected,
      spoilerSummary: metadata.spoilerSummary,
      clarificationOptions: metadata.clarificationOptions,
      newMemories,
    });

    let fullText = '';
    for await (const chunk of stream) {
      if (clientClosed) break;
      fullText += chunk;
      writeEvent('delta', { text: chunk });
    }

    const finalText = fullText.trim();
    if (!clientClosed && finalText) {
      const assistantMessage = appendMessage({
        userId: user.id,
        conversationId: conversation.id,
        role: 'assistant',
        content: finalText,
        metadata: {
          corrections: metadata.corrections,
          movies: metadata.matchedMovies,
          spoilerProtected: metadata.spoilerProtected,
          spoilerSummary: metadata.spoilerSummary,
          savedMemories: newMemories,
          clarificationOptions: metadata.clarificationOptions,
        },
      });
      const updatedConversation = getConversationForUser(user.id, conversation.id) ?? initialConversation;
      writeEvent('done', {
        conversation: updatedConversation,
        assistantMessage,
      });
    }
    if (!res.writableEnded) res.end();
  } catch (error) {
    const errMsg = error instanceof Error ? error.message : String(error);
    let friendly = 'CineMind AI could not generate a response right now. Please try again.';
    if (errMsg.includes('API_KEY_INVALID') || errMsg.includes('PERMISSION_DENIED') || errMsg.includes('403')) {
      friendly = 'The AI service rejected the configured key. Please verify GEMINI_API_KEY in Settings > Secrets.';
    } else if (errMsg.includes('RESOURCE_EXHAUSTED') || errMsg.includes('429')) {
      friendly = 'The AI service rate limit was reached. Please wait briefly and try again.';
    }
    writeEvent('error', { error: friendly });
    if (!res.writableEnded) res.end();
  }
});

// --- Movie Trivia / Quiz Generator (Gemini structured JSON) ---
app.post('/api/quiz/generate', async (req: Request, res: Response) => {
  if (!checkChatRateLimit(req.ip || 'local')) {
    res.status(429).json({ error: 'Too many requests. Please wait a moment and try again.' });
    return;
  }

  const parsed = quizRequestSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({ error: 'Please choose a topic (2-100 chars), difficulty, and question count (3-10).' });
    return;
  }

  if (!isLlmConfigured()) {
    res.status(503).json({
      error: 'The AI service is not configured yet. Please check GEMINI_API_KEY in Settings > Secrets, or play the Classic Catalog Quiz.',
    });
    return;
  }

  try {
    const questions = await generateAiQuizQuestions(parsed.data);
    res.json({ questions, topic: parsed.data.topic, difficulty: parsed.data.difficulty });
  } catch (error) {
    const errMsg = error instanceof Error ? error.message : String(error);
    if (errMsg.includes('API_KEY_INVALID') || errMsg.includes('PERMISSION_DENIED') || errMsg.includes('403')) {
      res.status(502).json({
        error: 'The AI service rejected the configured key. Please verify GEMINI_API_KEY in Settings > Secrets.',
      });
      return;
    }
    if (errMsg.includes('RESOURCE_EXHAUSTED') || errMsg.includes('429')) {
      res.status(429).json({
        error: 'The AI service rate limit was reached. Try the Classic Catalog Quiz or wait briefly.',
      });
      return;
    }
    res.status(502).json({
      error: 'Could not generate a custom quiz right now. Please try again or launch the Classic Catalog Quiz.',
    });
  }
});

// JSON 404 handler for unknown API routes
app.use('/api/*', (_req: Request, res: Response) => {
  res.status(404).json({ error: 'API route not found.' });
});

async function startServer() {
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output missing. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`CineMind AI server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start CineMind AI server:', err);
  process.exit(1);
});
