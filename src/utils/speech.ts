export interface SpeechRecognitionAlternativeLike {
  transcript: string;
  confidence: number;
}

export interface SpeechRecognitionResultLike {
  readonly isFinal: boolean;
  readonly length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

export interface SpeechRecognitionResultListLike {
  readonly length: number;
  [index: number]: SpeechRecognitionResultLike;
}

export interface SpeechRecognitionEventLike extends Event {
  readonly resultIndex: number;
  readonly results: SpeechRecognitionResultListLike;
}

export interface SpeechRecognitionErrorEventLike extends Event {
  readonly error: string;
  readonly message?: string;
}

export interface SpeechRecognitionLike extends EventTarget {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onstart: ((this: SpeechRecognitionLike, ev: Event) => void) | null;
  onend: ((this: SpeechRecognitionLike, ev: Event) => void) | null;
  onresult: ((this: SpeechRecognitionLike, ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((this: SpeechRecognitionLike, ev: SpeechRecognitionErrorEventLike) => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}

export type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

interface SpeechWindowLike {
  SpeechRecognition?: SpeechRecognitionCtor;
  webkitSpeechRecognition?: SpeechRecognitionCtor;
  speechSynthesis?: SpeechSynthesis;
  SpeechSynthesisUtterance?: typeof SpeechSynthesisUtterance;
}

export function getSpeechRecognitionConstructor(
  win: SpeechWindowLike | undefined = typeof window !== 'undefined'
    ? (window as unknown as SpeechWindowLike)
    : undefined
): SpeechRecognitionCtor | null {
  if (!win) return null;
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

export function isSpeechRecognitionSupported(win?: SpeechWindowLike): boolean {
  return getSpeechRecognitionConstructor(win) !== null;
}

export function isSpeechSynthesisSupported(
  win: SpeechWindowLike | undefined = typeof window !== 'undefined'
    ? (window as unknown as SpeechWindowLike)
    : undefined
): boolean {
  if (!win) return false;
  return Boolean(win.speechSynthesis && typeof win.SpeechSynthesisUtterance === 'function');
}

export function stripMarkdownForSpeech(markdown: string): string {
  return markdown
    .replace(/\r\n/g, '\n')
    // Remove code fences/backticks if any ever appear
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`([^`]+)`/g, '$1')
    // Strip markdown heading hashes
    .replace(/^#{1,6}\s+/gm, '')
    // Strip bullet/numbered list markers while keeping natural sentence pauses
    .replace(/^[\t ]*[-*•]\s+/gm, '')
    .replace(/^[\t ]*\d+\.\s+/gm, '')
    // Convert markdown links [text](url) -> text
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    // Strip bold/italic asterisks & underscores
    .replace(/\*{1,3}([^*\n]+)\*{1,3}/g, '$1')
    .replace(/_{1,3}([^_\n]+)_{1,3}/g, '$1')
    .replace(/\*/g, '')
    // Turn line breaks into brief pauses for spoken clarity
    .replace(/\n{2,}/g, '. ')
    .replace(/\n/g, ', ')
    .replace(/\.\s*\./g, '.')
    .replace(/,\s*,/g, ',')
    .replace(/\s+([,.!?;:])/g, '$1')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

export function formatSpeechError(errorCode: string): string {
  switch (errorCode) {
    case 'not-allowed':
    case 'service-not-allowed':
      return 'Microphone access was blocked. Allow microphone permission in your browser settings to use voice input.';
    case 'no-speech':
      return 'No speech was detected. Try speaking closer to your microphone.';
    case 'audio-capture':
      return 'No microphone was found. Connect a microphone and try again.';
    case 'network':
      return 'Voice recognition hit a network issue. Check your connection and try again.';
    case 'aborted':
      return '';
    default:
      return 'Voice input encountered an error. Please try again or type your question.';
  }
}

export interface VoiceLike {
  name: string;
  lang: string;
  default?: boolean;
  localService?: boolean;
}

export function pickPreferredEnglishVoice<T extends VoiceLike>(voices: T[]): T | null {
  if (!voices || voices.length === 0) return null;
  const english = voices.filter((v) => /^en([-_]|$)/i.test(v.lang));
  if (english.length === 0) return voices[0] ?? null;

  const preferredKeywords = ['natural', 'neural', 'google us english', 'samantha', 'daniel', 'aria', 'guy'];
  for (const kw of preferredKeywords) {
    const match = english.find((v) => v.name.toLowerCase().includes(kw));
    if (match) return match;
  }

  return (
    english.find((v) => /^en-US/i.test(v.lang) && v.default) ??
    english.find((v) => /^en-US/i.test(v.lang)) ??
    english[0]
  );
}
