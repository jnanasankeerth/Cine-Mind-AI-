export type MemoryCategory = 'genre' | 'actor' | 'director' | 'movie' | 'preference';

export interface MovieRecord {
  id: number;
  tmdbId?: number;
  title: string;
  year: number;
  releaseDate: string;
  genres: string[];
  director: string;
  cast: string[];
  rating: number;
  runtimeMinutes: number;
  tagline: string;
  overview: string;
  endingExplanation: string;
  posterUrl: string | null;
  accentFrom: string;
  accentTo: string;
  trending?: boolean;
  source?: 'catalog' | 'tmdb';
}

export interface SpellingCorrection {
  original: string;
  corrected: string;
  confidence: number;
  kind: 'movie' | 'director' | 'actor' | 'term';
  ambiguousCandidates?: Array<{ id: number; title: string; year: number; score: number }>;
}

export interface ChatMessage {
  id: string;
  conversationId: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: string;
  corrections?: SpellingCorrection[];
  movies?: MovieRecord[];
  spoilerProtected?: boolean;
  spoilerSummary?: string;
  savedMemories?: MemoryItem[];
  clarificationOptions?: Array<{ title: string; year: number }>;
}

export interface ConversationSummary {
  id: string;
  userId: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  messageCount: number;
  preview: string;
}

export interface MemoryItem {
  id: string;
  userId: string;
  category: MemoryCategory;
  key: string;
  value: string;
  sourceMessage?: string;
  createdAt: string;
}

export interface UserProfile {
  id: string;
  name: string;
  createdAt: string;
  spoilerWarnings: boolean;
  responseStyle: 'concise' | 'detailed' | 'critic';
}

export interface SystemCapabilities {
  llmConfigured: boolean;
  llmModel: string;
  tmdbConfigured: boolean;
  database: string;
  framework: string;
}

export interface ChatApiResponse {
  conversation: ConversationSummary;
  userMessage: ChatMessage;
  assistantMessage: ChatMessage;
  corrections: SpellingCorrection[];
  newMemories: MemoryItem[];
}
