import type { QuizDifficulty, QuizQuestion } from '../shared/quiz';
import type {
  ChatApiResponse,
  ChatMessage,
  ConversationSummary,
  MemoryCategory,
  MemoryItem,
  MovieRecord,
  SpellingCorrection,
  SystemCapabilities,
  UserProfile,
} from '../shared/types';

export interface StreamMetaEvent {
  conversation: ConversationSummary;
  userMessage: ChatMessage;
  corrections: SpellingCorrection[];
  matchedMovies: MovieRecord[];
  spoilerProtected: boolean;
  spoilerSummary?: string;
  clarificationOptions?: Array<{ title: string; year: number }>;
  newMemories: MemoryItem[];
}

export interface StreamDoneEvent {
  conversation: ConversationSummary;
  assistantMessage: ChatMessage;
}

async function requestJson<T>(
  url: string,
  options: RequestInit = {},
  userId?: string
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };
  if (userId) {
    headers['X-User-Id'] = userId;
  }

  const res = await fetch(url, { ...options, headers });
  const data = (await res.json().catch(() => ({}))) as { error?: string } & T;
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export const api = {
  getStatus: () => requestJson<SystemCapabilities>('/api/status'),

  listProfiles: () => requestJson<{ profiles: UserProfile[] }>('/api/profiles'),

  createProfile: (name: string) =>
    requestJson<{ profile: UserProfile }>('/api/profiles', {
      method: 'POST',
      body: JSON.stringify({ name }),
    }),

  updateMyProfile: (
    userId: string,
    updates: { name?: string; spoilerWarnings?: boolean; responseStyle?: UserProfile['responseStyle'] }
  ) =>
    requestJson<{ profile: UserProfile }>(
      '/api/profiles/me',
      {
        method: 'PATCH',
        body: JSON.stringify(updates),
      },
      userId
    ),

  getTrendingMovies: () =>
    requestJson<{ movies: MovieRecord[]; source: 'tmdb' | 'catalog' }>('/api/movies/trending'),

  searchMovies: (params: { q?: string; genre?: string; year?: string }) => {
    const sp = new URLSearchParams();
    if (params.q) sp.set('q', params.q);
    if (params.genre && params.genre !== 'all') sp.set('genre', params.genre);
    if (params.year && params.year !== 'all') sp.set('year', params.year);
    const qs = sp.toString();
    return requestJson<{ movies: MovieRecord[]; source: 'tmdb' | 'catalog' }>(
      `/api/movies/search${qs ? `?${qs}` : ''}`
    );
  },

  getMovieDetails: (id: number) => requestJson<{ movie: MovieRecord }>(`/api/movies/${id}`),

  listConversations: (userId: string) =>
    requestJson<{ conversations: ConversationSummary[] }>('/api/conversations', {}, userId),

  createConversation: (userId: string, title?: string) =>
    requestJson<{ conversation: ConversationSummary }>(
      '/api/conversations',
      {
        method: 'POST',
        body: JSON.stringify({ title }),
      },
      userId
    ),

  getMessages: (userId: string, conversationId: string) =>
    requestJson<{ conversation: ConversationSummary; messages: ChatMessage[] }>(
      `/api/conversations/${encodeURIComponent(conversationId)}/messages`,
      {},
      userId
    ),

  deleteConversation: (userId: string, conversationId: string) =>
    requestJson<{ ok: boolean }>(
      `/api/conversations/${encodeURIComponent(conversationId)}`,
      { method: 'DELETE' },
      userId
    ),

  clearConversation: (userId: string, conversationId: string) =>
    requestJson<{ ok: boolean }>(
      `/api/conversations/${encodeURIComponent(conversationId)}/clear`,
      { method: 'POST' },
      userId
    ),

  sendChatMessage: (userId: string, payload: { conversationId?: string; message: string }) =>
    requestJson<ChatApiResponse>(
      '/api/chat',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      userId
    ),

  streamChatMessage: async (
    userId: string,
    payload: { conversationId?: string; message: string },
    handlers: {
      onMeta?: (data: StreamMetaEvent) => void;
      onDelta?: (text: string) => void;
      onDone?: (data: StreamDoneEvent) => void;
    }
  ): Promise<void> => {
    const res = await fetch('/api/chat/stream', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-User-Id': userId,
      },
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      const errData = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(errData.error || `Request failed (${res.status})`);
    }

    if (!res.body) {
      throw new Error('Streaming response body is unavailable.');
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      const frames = buffer.split('\n\n');
      buffer = frames.pop() ?? '';

      for (const frame of frames) {
        const lines = frame.split('\n');
        let eventName = 'message';
        let dataLine = '';
        for (const line of lines) {
          if (line.startsWith('event:')) {
            eventName = line.slice(6).trim();
          } else if (line.startsWith('data:')) {
            dataLine += line.slice(5).trim();
          }
        }
        if (!dataLine) continue;
        const parsed = JSON.parse(dataLine) as Record<string, unknown>;
        if (eventName === 'meta') {
          handlers.onMeta?.(parsed as unknown as StreamMetaEvent);
        } else if (eventName === 'delta' && typeof parsed.text === 'string') {
          handlers.onDelta?.(parsed.text);
        } else if (eventName === 'done') {
          handlers.onDone?.(parsed as unknown as StreamDoneEvent);
        } else if (eventName === 'error') {
          throw new Error(typeof parsed.error === 'string' ? parsed.error : 'Stream interrupted.');
        }
      }
    }
  },

  listMemories: (userId: string) =>
    requestJson<{ memories: MemoryItem[] }>('/api/memories', {}, userId),

  addMemory: (
    userId: string,
    payload: { category: MemoryCategory; key: string; value: string }
  ) =>
    requestJson<{ memory: MemoryItem }>(
      '/api/memories',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      userId
    ),

  deleteMemory: (userId: string, memoryId: string) =>
    requestJson<{ ok: boolean }>(
      `/api/memories/${encodeURIComponent(memoryId)}`,
      { method: 'DELETE' },
      userId
    ),

  clearMemories: (userId: string) =>
    requestJson<{ ok: boolean; removedCount: number }>(
      '/api/memories',
      { method: 'DELETE' },
      userId
    ),

  generateAiQuiz: (payload: { topic: string; difficulty: QuizDifficulty; count: number }) =>
    requestJson<{ questions: QuizQuestion[]; topic: string; difficulty: QuizDifficulty }>(
      '/api/quiz/generate',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    ),
};
