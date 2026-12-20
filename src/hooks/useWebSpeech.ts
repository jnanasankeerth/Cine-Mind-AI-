import { useCallback, useEffect, useRef, useState } from 'react';
import {
  formatSpeechError,
  getSpeechRecognitionConstructor,
  isSpeechRecognitionSupported,
  isSpeechSynthesisSupported,
  pickPreferredEnglishVoice,
  stripMarkdownForSpeech,
  type SpeechRecognitionLike,
} from '../utils/speech';

const AUTO_SPEAK_KEY = 'cinemind_auto_speak';

interface UseWebSpeechOptions {
  onFinalTranscript?: (text: string) => void;
  onInterimTranscript?: (text: string) => void;
}

export function useWebSpeech(options: UseWebSpeechOptions = {}) {
  const onFinalRef = useRef(options.onFinalTranscript);
  const onInterimRef = useRef(options.onInterimTranscript);

  useEffect(() => {
    onFinalRef.current = options.onFinalTranscript;
    onInterimRef.current = options.onInterimTranscript;
  }, [options.onFinalTranscript, options.onInterimTranscript]);

  const recognitionSupported = isSpeechRecognitionSupported();
  const synthesisSupported = isSpeechSynthesisSupported();

  const [isListening, setIsListening] = useState(false);
  const [interimTranscript, setInterimTranscript] = useState('');
  const [speechError, setSpeechError] = useState<string | null>(null);
  const [speakingMessageId, setSpeakingMessageId] = useState<string | null>(null);
  const [autoSpeak, setAutoSpeakState] = useState<boolean>(() => {
    try {
      return localStorage.getItem(AUTO_SPEAK_KEY) === 'true';
    } catch {
      return false;
    }
  });

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const finalBufferRef = useRef('');

  const setAutoSpeak = useCallback((enabled: boolean) => {
    setAutoSpeakState(enabled);
    try {
      localStorage.setItem(AUTO_SPEAK_KEY, String(enabled));
    } catch {
      // ignore storage errors
    }
    if (!enabled && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      setSpeakingMessageId(null);
    }
  }, []);

  const stopListening = useCallback(() => {
    try {
      recognitionRef.current?.stop();
    } catch {
      // already stopped
    }
    setIsListening(false);
  }, []);

  const stopSpeaking = useCallback(() => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setSpeakingMessageId(null);
  }, []);

  const startListening = useCallback(() => {
    setSpeechError(null);
    const Ctor = getSpeechRecognitionConstructor();
    if (!Ctor) {
      setSpeechError('Voice input is not supported in this browser. Try Chrome or Edge.');
      return;
    }

    // Cancel any ongoing read-aloud so microphone does not capture assistant audio
    stopSpeaking();

    try {
      recognitionRef.current?.abort();
    } catch {
      // ignore
    }

    const recognition = new Ctor();
    recognition.lang = 'en-US';
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;
    finalBufferRef.current = '';
    setInterimTranscript('');

    recognition.onstart = () => {
      setIsListening(true);
      setSpeechError(null);
    };

    recognition.onresult = (event) => {
      let finalChunk = '';
      let interimChunk = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i];
        const phrase = result[0]?.transcript ?? '';
        if (result.isFinal) {
          finalChunk += phrase;
        } else {
          interimChunk += phrase;
        }
      }

      if (finalChunk.trim()) {
        finalBufferRef.current = `${finalBufferRef.current} ${finalChunk}`.trim();
        onFinalRef.current?.(finalBufferRef.current);
      }

      const combinedInterim = `${finalBufferRef.current} ${interimChunk}`.trim();
      setInterimTranscript(combinedInterim);
      onInterimRef.current?.(combinedInterim);
    };

    recognition.onerror = (event) => {
      const msg = formatSpeechError(event.error);
      if (msg) setSpeechError(msg);
      setIsListening(false);
    };

    recognition.onend = () => {
      setIsListening(false);
      setInterimTranscript('');
      recognitionRef.current = null;
    };

    recognitionRef.current = recognition;
    try {
      recognition.start();
    } catch {
      setIsListening(false);
      setSpeechError('Could not start voice input. Please try again.');
    }
  }, [stopSpeaking]);

  const toggleListening = useCallback(() => {
    if (isListening) {
      stopListening();
    } else {
      startListening();
    }
  }, [isListening, startListening, stopListening]);

  const speakMessage = useCallback(
    (messageId: string, rawText: string) => {
      if (!synthesisSupported) {
        setSpeechError('Read aloud is not supported in this browser.');
        return;
      }

      // Clicking the active message button acts as a Stop toggle
      if (speakingMessageId === messageId) {
        stopSpeaking();
        return;
      }

      const cleaned = stripMarkdownForSpeech(rawText);
      if (!cleaned) return;

      const synth = window.speechSynthesis;
      synth.cancel();

      const utterance = new SpeechSynthesisUtterance(cleaned);
      utterance.lang = 'en-US';
      utterance.rate = 1.0;
      utterance.pitch = 1.0;

      const preferred = pickPreferredEnglishVoice(synth.getVoices());
      if (preferred) {
        utterance.voice = preferred;
      }

      utterance.onstart = () => setSpeakingMessageId(messageId);
      utterance.onend = () => setSpeakingMessageId((curr) => (curr === messageId ? null : curr));
      utterance.onerror = () => setSpeakingMessageId((curr) => (curr === messageId ? null : curr));

      setSpeakingMessageId(messageId);
      synth.speak(utterance);
    },
    [speakingMessageId, stopSpeaking, synthesisSupported]
  );

  // Clean up active recognition or speech synthesis on unmount
  useEffect(() => {
    return () => {
      try {
        recognitionRef.current?.abort();
      } catch {
        // ignore
      }
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  return {
    recognitionSupported,
    synthesisSupported,
    isListening,
    interimTranscript,
    speechError,
    clearSpeechError: () => setSpeechError(null),
    startListening,
    stopListening,
    toggleListening,
    speakingMessageId,
    speakMessage,
    stopSpeaking,
    autoSpeak,
    setAutoSpeak,
  };
}
