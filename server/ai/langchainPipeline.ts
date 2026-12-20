import { GoogleGenAI } from '@google/genai';
import { AIMessage, HumanMessage } from '@langchain/core/messages';
import { ChatPromptTemplate, MessagesPlaceholder } from '@langchain/core/prompts';
import { RunnableLambda } from '@langchain/core/runnables';
import {
  correctCommonTerms,
  detectSpoilerIntent,
  matchMoviesInQuery,
  matchPersonInQuery,
} from '../../src/shared/fuzzy';
import type {
  ChatMessage,
  MemoryItem,
  MovieRecord,
  SpellingCorrection,
  UserProfile,
} from '../../src/shared/types';
import { retrieveRelevantMemories } from '../memory/memoryExtractor';

export const GEMINI_MODEL = 'gemini-helium';

let cachedClient: GoogleGenAI | null = null;

export function isLlmConfigured(): boolean {
  const key = process.env.GEMINI_API_KEY?.trim();
  return Boolean(key && key.length > 10 && !key.startsWith('MY_'));
}

function getGeminiClient(): GoogleGenAI {
  if (!isLlmConfigured()) {
    throw new Error('GEMINI_API_KEY_MISSING');
  }
  if (!cachedClient) {
    cachedClient = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY!.trim(),
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return cachedClient;
}

function formatMoviesContext(movies: MovieRecord[], includeEnding: boolean): string {
  if (movies.length === 0) return 'No exact local catalog match found; answer using your English cinema knowledge.';
  return movies
    .map((m) => {
      const base = [
        `Title: ${m.title} (${m.year})`,
        `Release Date: ${m.releaseDate}`,
        `Genres: ${m.genres.join(', ')}`,
        `Director: ${m.director}`,
        `Cast: ${m.cast.join(', ')}`,
        `Rating: ${m.rating}/10 · Runtime: ${m.runtimeMinutes} min`,
        `Plot: ${m.overview}`,
      ];
      if (includeEnding) {
        base.push(`Ending Explanation: ${m.endingExplanation}`);
      }
      return base.join('\n');
    })
    .join('\n\n---\n\n');
}

function formatMemoriesContext(memories: MemoryItem[]): string {
  if (memories.length === 0) return 'None saved yet for this user profile.';
  return memories.map((m) => `- [${m.category}] ${m.value}`).join('\n');
}

interface PreparedRequest {
  sysMsg: string;
  transcript: Array<{ role: 'user' | 'assistant'; text: string }>;
  currentText: string;
  corrections: SpellingCorrection[];
  matchedMovies: MovieRecord[];
  spoilerProtected: boolean;
  spoilerSummary?: string;
  clarificationOptions?: Array<{ title: string; year: number }>;
}

// LangChain ChatPromptTemplate -> RunnableLambda (Gemini Interactions API)
const cineMindPrompt = ChatPromptTemplate.fromMessages([
  ['system', '{systemContext}'],
  new MessagesPlaceholder('historyMessages'),
  ['human', '{userInput}'],
]);

function buildInputBlocks(
  transcript: Array<{ role: 'user' | 'assistant'; text: string }>,
  userMessage: string
) {
  return [
    ...transcript.slice(-6).map((turn) => ({
      type: turn.role === 'user' ? ('user_input' as const) : ('model_output' as const),
      content: [{ type: 'text' as const, text: turn.text }],
    })),
    {
      type: 'user_input' as const,
      content: [{ type: 'text' as const, text: userMessage }],
    },
  ];
}

async function callGeminiInteractionsWithRetry(
  systemInstruction: string,
  transcript: Array<{ role: 'user' | 'assistant'; text: string }>,
  userMessage: string
): Promise<string> {
  const ai = getGeminiClient();
  const inputBlocks = buildInputBlocks(transcript, userMessage);

  let lastError: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const interaction = await ai.interactions.create({
        model: GEMINI_MODEL,
        system_instruction: systemInstruction,
        input: inputBlocks,
        generation_config: { thinking_level: 'minimal' },
        store: false,
      });
      const text = interaction.output_text?.trim();
      if (!text) {
        throw new Error('EMPTY_MODEL_RESPONSE');
      }
      return text;
    } catch (error) {
      lastError = error;
      if (attempt === 0) {
        await new Promise((resolve) => setTimeout(resolve, 250));
      }
    }
  }
  throw lastError;
}

async function* streamGeminiInteractionsWithRetry(
  systemInstruction: string,
  transcript: Array<{ role: 'user' | 'assistant'; text: string }>,
  userMessage: string
): AsyncGenerator<string, string, void> {
  const ai = getGeminiClient();
  const inputBlocks = buildInputBlocks(transcript, userMessage);

  let lastError: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    let emittedAny = false;
    let fullText = '';
    try {
      const stream = await ai.interactions.create({
        model: GEMINI_MODEL,
        system_instruction: systemInstruction,
        input: inputBlocks,
        generation_config: { thinking_level: 'minimal' },
        stream: true,
        store: false,
      });

      for await (const event of stream) {
        if (event.event_type === 'step.delta' && event.delta.type === 'text' && event.delta.text) {
          emittedAny = true;
          fullText += event.delta.text;
          yield event.delta.text;
        }
      }

      if (!fullText.trim()) {
        throw new Error('EMPTY_MODEL_RESPONSE');
      }
      return fullText.trim();
    } catch (error) {
      lastError = error;
      if (!emittedAny && attempt === 0) {
        await new Promise((resolve) => setTimeout(resolve, 250));
        continue;
      }
      throw error;
    }
  }
  throw lastError;
}

export interface PipelineResult {
  replyText: string;
  corrections: SpellingCorrection[];
  matchedMovies: MovieRecord[];
  spoilerProtected: boolean;
  spoilerSummary?: string;
  clarificationOptions?: Array<{ title: string; year: number }>;
}

export type PipelineMetadata = Omit<PipelineResult, 'replyText'>;

async function prepareCineMindRequest(params: {
  user: UserProfile;
  userMessage: string;
  history: ChatMessage[];
  memories: MemoryItem[];
  catalog: MovieRecord[];
}): Promise<PreparedRequest> {
  const { user, userMessage, history, memories, catalog } = params;

  // 1. Intelligent spelling correction & RapidFuzz-equivalent matching
  const { correctedText, termCorrections } = correctCommonTerms(userMessage);
  const movieMatchResult = matchMoviesInQuery(correctedText, catalog);
  const personMatch = matchPersonInQuery(correctedText, catalog);

  const corrections: SpellingCorrection[] = [...termCorrections, ...movieMatchResult.corrections];
  if (personMatch && personMatch.original.toLowerCase() !== personMatch.name.toLowerCase()) {
    corrections.push({
      original: personMatch.original,
      corrected: personMatch.name,
      confidence: personMatch.score,
      kind: personMatch.kind,
    });
  }

  let referencedMovies = movieMatchResult.matches.map((m) => m.movie);
  if (personMatch) {
    const personMovies = catalog.filter(
      (m) =>
        m.director.toLowerCase().includes(personMatch.name.toLowerCase()) ||
        m.cast.some((a) => a.toLowerCase().includes(personMatch.name.toLowerCase()))
    );
    for (const pm of personMovies) {
      if (!referencedMovies.some((existing) => existing.id === pm.id)) {
        referencedMovies.push(pm);
      }
    }
  }

  if (
    referencedMovies.length === 0 &&
    /\b(he|she|they|him|her|his|that movie|this film|other movies|more like)\b/i.test(correctedText)
  ) {
    const lastAssistantWithMovie = [...history].reverse().find((m) => m.role === 'assistant' && m.movies?.length);
    if (lastAssistantWithMovie?.movies?.length) {
      const anchor = lastAssistantWithMovie.movies[0];
      referencedMovies = catalog
        .filter((m) => m.director === anchor.director || m.genres.some((g) => anchor.genres.includes(g)))
        .slice(0, 4);
    }
  }

  const relevantMemories = retrieveRelevantMemories(memories, correctedText);
  const isRecommendation = /\b(recommend|suggest|watch next|best movies|movies like)\b/i.test(correctedText);
  if (referencedMovies.length === 0 && isRecommendation) {
    const preferredGenres = relevantMemories
      .filter((m) => m.category === 'genre')
      .map((m) => m.key.toLowerCase());
    const preferredDirectors = relevantMemories
      .filter((m) => m.category === 'director')
      .map((m) => m.key.toLowerCase());

    referencedMovies = catalog
      .filter((m) => {
        const genreHit = preferredGenres.some((g) => m.genres.some((mg) => mg.toLowerCase() === g));
        const dirHit = preferredDirectors.some((d) => m.director.toLowerCase().includes(d));
        return genreHit || dirHit;
      })
      .slice(0, 4);

    if (referencedMovies.length === 0) {
      referencedMovies = catalog.filter((m) => m.trending).slice(0, 4);
    }
  }

  const isAmbiguous = movieMatchResult.ambiguous && movieMatchResult.matches.length >= 2;
  const clarificationOptions = isAmbiguous
    ? movieMatchResult.matches.slice(0, 3).map((m) => ({ title: m.movie.title, year: m.movie.year }))
    : undefined;

  const spoilerRequested = detectSpoilerIntent(correctedText);
  const spoilerProtected = Boolean(spoilerRequested && user.spoilerWarnings && !isAmbiguous);

  const styleGuide =
    user.responseStyle === 'concise'
      ? 'Keep answers crisp, punchy, and under 120 words unless comparing two films.'
      : user.responseStyle === 'critic'
      ? 'Write like a thoughtful film critic highlighting cinematography, themes, score, and directorial craft concisely.'
      : 'Write naturally, warmly, and directly with short, well-structured paragraphs.';

  const entityCorrections = corrections.filter((c) => c.kind !== 'term');
  const correctionDirective = isAmbiguous
    ? `CRITICAL: The user's title reference matches multiple English films (${clarificationOptions!.map((c) => `${c.title} (${c.year})`).join(', ')}). Politely ask which movie they mean before giving detailed spoilers or plot analysis. Briefly mention what distinguishes each choice in 1 sentence.`
    : entityCorrections.length > 0
    ? `Spelling corrections detected: ${entityCorrections.map((c) => `"${c.original}" -> "${c.corrected}" (${c.kind})`).join(', ')}. Begin naturally with "Did you mean **${entityCorrections[0].corrected}**?" and then answer thoroughly without unnecessary interruption.`
    : corrections.length > 0
    ? `Minor question typos understood silently: ${corrections.map((c) => `"${c.original}" -> "${c.corrected}"`).join(', ')}. Answer naturally without calling out minor spelling typos.`
    : 'No spelling correction needed.';

  const spoilerDirective = spoilerProtected
    ? 'The user is asking about a plot ending or twist. Provide a spoiler-free setup and thematic framing in the main answer (avoid revealing the final twist directly inside the main answer body), because the UI will show an expandable Spoiler Shield card with the full ending explanation right underneath.'
    : 'Answer directly. If you must mention a major twist, add a concise inline spoiler note.';

  const systemContext = [
    'You are CineMind AI, an expert, warm, fast assistant specializing exclusively in English-language cinema.',
    styleGuide,
    correctionDirective,
    spoilerDirective,
    'Use the user preferences and conversation history naturally when recommending or answering follow-up questions.',
    'Never invent fake release dates, ratings, or directors. When comparing two movies, highlight story, themes, pacing, directorial style, and genre differences cleanly.',
    'Use clean short paragraphs, bold movie titles or names (**Title**), and standard "- " bullet lists without triple asterisks.',
    'Do not use markdown code fences or technical jargon about prompts, databases, or pipelines.',
    '',
    'Saved User Preferences:',
    formatMemoriesContext(relevantMemories),
    '',
    'Catalog Facts:',
    formatMoviesContext(referencedMovies.slice(0, 4), !spoilerProtected),
  ].join('\n');

  const historyMessages = history.slice(-6).map((msg) =>
    msg.role === 'user' ? new HumanMessage(msg.content) : new AIMessage(msg.content)
  );

  // Use LangChain ChatPromptTemplate Runnable to assemble messages
  const promptValue = await cineMindPrompt.invoke({
    systemContext,
    historyMessages,
    userInput: userMessage,
  });

  const msgs = promptValue.toChatMessages();
  const sysMsg = String(msgs[0]?.content ?? systemContext);
  const transcript = msgs.slice(1, -1).map((m) => ({
    role: (m._getType() === 'human' ? 'user' : 'assistant') as 'user' | 'assistant',
    text: String(m.content),
  }));
  const currentText = String(msgs[msgs.length - 1]?.content ?? userMessage);

  const spoilerSummary =
    spoilerProtected && referencedMovies.length > 0
      ? referencedMovies[0].endingExplanation
      : undefined;

  return {
    sysMsg,
    transcript,
    currentText,
    corrections,
    matchedMovies: referencedMovies.slice(0, 4),
    spoilerProtected: Boolean(spoilerProtected && spoilerSummary),
    spoilerSummary,
    clarificationOptions,
  };
}

export async function runCineMindPipeline(params: {
  user: UserProfile;
  userMessage: string;
  history: ChatMessage[];
  memories: MemoryItem[];
  catalog: MovieRecord[];
}): Promise<PipelineResult> {
  const prepared = await prepareCineMindRequest(params);

  const llmRunnable = RunnableLambda.from(async (req: PreparedRequest) =>
    callGeminiInteractionsWithRetry(req.sysMsg, req.transcript, req.currentText)
  );

  const replyText = await llmRunnable.invoke(prepared);

  return {
    replyText,
    corrections: prepared.corrections,
    matchedMovies: prepared.matchedMovies,
    spoilerProtected: prepared.spoilerProtected,
    spoilerSummary: prepared.spoilerSummary,
    clarificationOptions: prepared.clarificationOptions,
  };
}

export async function prepareAndStreamCineMindPipeline(params: {
  user: UserProfile;
  userMessage: string;
  history: ChatMessage[];
  memories: MemoryItem[];
  catalog: MovieRecord[];
}): Promise<{
  metadata: PipelineMetadata;
  stream: AsyncGenerator<string, string, void>;
}> {
  const prepared = await prepareCineMindRequest(params);
  return {
    metadata: {
      corrections: prepared.corrections,
      matchedMovies: prepared.matchedMovies,
      spoilerProtected: prepared.spoilerProtected,
      spoilerSummary: prepared.spoilerSummary,
      clarificationOptions: prepared.clarificationOptions,
    },
    stream: streamGeminiInteractionsWithRetry(
      prepared.sysMsg,
      prepared.transcript,
      prepared.currentText
    ),
  };
}

export async function generateAiQuizQuestions(params: {
  topic: string;
  difficulty: 'easy' | 'medium' | 'hard';
  count: number;
}): Promise<
  Array<{
    id: string;
    prompt: string;
    options: [string, string, string, string];
    correctIndex: number;
    explanation: string;
    category: string;
    difficulty: 'easy' | 'medium' | 'hard';
  }>
> {
  const ai = getGeminiClient();
  const safeCount = Math.max(3, Math.min(10, Math.round(params.count)));
  const cleanTopic = params.topic.trim() || 'English Cinema Classics';

  const systemInstruction = [
    'You are an expert English-language cinema trivia host.',
    `Generate exactly ${safeCount} factually accurate multiple-choice quiz questions about "${cleanTopic}" at ${params.difficulty} difficulty.`,
    'Every question must focus on English-language movies (directors, actors, release years, iconic scenes, plots, Oscars, cinematography, or scores).',
    'Provide exactly 4 distinct plausible answer choices per question with exactly 1 unambiguously correct answer.',
    'Do not reveal the answer inside the question prompt. Keep explanations concise (1-2 sentences) and fun.',
    'Do not include spoilers for major twist endings unless the question is purely about a well-known premise.',
  ].join('\n');

  const interaction = await ai.interactions.create({
    model: GEMINI_MODEL,
    system_instruction: systemInstruction,
    input: `Create ${safeCount} ${params.difficulty} English movie trivia questions on the topic: ${cleanTopic}.`,
    generation_config: { thinking_level: 'minimal' },
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          questions: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                prompt: { type: 'string', description: 'The trivia question prompt.' },
                options: {
                  type: 'array',
                  items: { type: 'string' },
                  description: 'Exactly 4 distinct multiple-choice answer options.',
                },
                correctIndex: {
                  type: 'integer',
                  description: 'Zero-based index (0, 1, 2, or 3) of the correct answer in options.',
                },
                explanation: {
                  type: 'string',
                  description: 'Concise 1-2 sentence explanation of the correct answer.',
                },
                category: {
                  type: 'string',
                  description: 'Short label such as Director, Cast, Release Year, Awards, Quote, or Plot.',
                },
              },
              required: ['prompt', 'options', 'correctIndex', 'explanation', 'category'],
            },
          },
        },
        required: ['questions'],
      },
    },
  });

  const rawJson = interaction.output_text?.trim();
  if (!rawJson) {
    throw new Error('EMPTY_MODEL_RESPONSE');
  }

  const parsed = JSON.parse(rawJson) as {
    questions?: Array<{
      prompt?: unknown;
      options?: unknown;
      correctIndex?: unknown;
      explanation?: unknown;
      category?: unknown;
    }>;
  };

  if (!Array.isArray(parsed.questions) || parsed.questions.length === 0) {
    throw new Error('INVALID_QUIZ_RESPONSE');
  }

  const stamp = Date.now();
  const normalized = parsed.questions
    .map((q, idx) => {
      const prompt = typeof q.prompt === 'string' ? q.prompt.trim() : '';
      const rawOpts = Array.isArray(q.options)
        ? q.options.filter((o): o is string => typeof o === 'string' && o.trim().length > 0).map((o) => o.trim())
        : [];
      const correctIndex = Number(q.correctIndex);
      const explanation = typeof q.explanation === 'string' ? q.explanation.trim() : '';
      const category = typeof q.category === 'string' && q.category.trim() ? q.category.trim() : 'Cinema';

      if (
        !prompt ||
        rawOpts.length !== 4 ||
        new Set(rawOpts.map((o) => o.toLowerCase())).size !== 4 ||
        !Number.isInteger(correctIndex) ||
        correctIndex < 0 ||
        correctIndex > 3 ||
        !explanation
      ) {
        return null;
      }

      return {
        id: `ai-quiz-${stamp}-${idx}`,
        prompt,
        options: [rawOpts[0], rawOpts[1], rawOpts[2], rawOpts[3]] as [string, string, string, string],
        correctIndex,
        explanation,
        category,
        difficulty: params.difficulty,
      };
    })
    .filter((q): q is NonNullable<typeof q> => q !== null);

  if (normalized.length === 0) {
    throw new Error('INVALID_QUIZ_RESPONSE');
  }

  return normalized;
}
