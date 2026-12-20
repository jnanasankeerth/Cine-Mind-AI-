import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { ChatView } from './components/ChatView';
import { HistoryDrawer } from './components/HistoryDrawer';
import { MovieModal } from './components/MovieModal';
import { TopNav, type ActiveTab } from './components/TopNav';
import { useWebSpeech } from './hooks/useWebSpeech';
import { api } from './services/api';

const DiscoverView = lazy(() =>
  import('./components/DiscoverView').then((m) => ({ default: m.DiscoverView }))
);
const QuizView = lazy(() =>
  import('./components/QuizView').then((m) => ({ default: m.QuizView }))
);
const SettingsView = lazy(() =>
  import('./components/SettingsView').then((m) => ({ default: m.SettingsView }))
);
import type {
  ChatMessage,
  ConversationSummary,
  MovieRecord,
  SystemCapabilities,
  UserProfile,
} from './shared/types';

const PROFILE_STORAGE_KEY = 'cinemind_active_profile';
const CONV_STORAGE_PREFIX = 'cinemind_active_conv_';

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('chat');
  const [historyOpen, setHistoryOpen] = useState(false);

  const [capabilities, setCapabilities] = useState<SystemCapabilities | null>(null);
  const [profiles, setProfiles] = useState<UserProfile[]>([]);
  const [activeProfileId, setActiveProfileId] = useState<string>(() => {
    try {
      return localStorage.getItem(PROFILE_STORAGE_KEY) || 'default-member';
    } catch {
      return 'default-member';
    }
  });

  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);

  const [trendingMovies, setTrendingMovies] = useState<MovieRecord[]>([]);
  const [loadingTrending, setLoadingTrending] = useState(true);
  const [selectedMovie, setSelectedMovie] = useState<MovieRecord | null>(null);

  const [sending, setSending] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [prefillText, setPrefillText] = useState<string | null>(null);

  const webSpeech = useWebSpeech({
    onFinalTranscript: (transcript) => {
      setPrefillText(transcript);
    },
  });

  const activeProfile = profiles.find((p) => p.id === activeProfileId) ?? profiles[0] ?? null;

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const [statusRes, profilesRes] = await Promise.all([
          api.getStatus(),
          api.listProfiles(),
        ]);
        if (!mounted) return;
        setCapabilities(statusRes);
        setProfiles(profilesRes.profiles);
        if (!profilesRes.profiles.some((p) => p.id === activeProfileId) && profilesRes.profiles[0]) {
          setActiveProfileId(profilesRes.profiles[0].id);
        }
      } catch {
        // leave empty gracefully
      }
    })();

    (async () => {
      try {
        const trendingRes = await api.getTrendingMovies();
        if (mounted) setTrendingMovies(trendingRes.movies);
      } catch {
        if (mounted) setTrendingMovies([]);
      } finally {
        if (mounted) setLoadingTrending(false);
      }
    })();

    return () => {
      mounted = false;
    };
  }, []);

  const refreshProfileData = useCallback(async (userId: string) => {
    try {
      const convRes = await api.listConversations(userId);
      setConversations(convRes.conversations);

      let savedConvId: string | null = null;
      try {
        savedConvId = localStorage.getItem(`${CONV_STORAGE_PREFIX}${userId}`);
      } catch {
        savedConvId = null;
      }

      const validSaved = convRes.conversations.find((c) => c.id === savedConvId);
      if (validSaved) {
        setActiveConversationId(validSaved.id);
        const msgRes = await api.getMessages(userId, validSaved.id);
        setMessages(msgRes.messages);
      } else {
        setActiveConversationId(null);
        setMessages([]);
      }
    } catch (err) {
      setChatError(err instanceof Error ? err.message : 'Unable to load conversation history.');
    }
  }, []);

  useEffect(() => {
    if (!activeProfileId || profiles.length === 0) return;
    if (!profiles.some((p) => p.id === activeProfileId)) return;
    try {
      localStorage.setItem(PROFILE_STORAGE_KEY, activeProfileId);
    } catch {
      // ignore
    }
    setChatError(null);
    void refreshProfileData(activeProfileId);
  }, [activeProfileId, profiles.length, refreshProfileData]);

  async function handleSelectConversation(convId: string) {
    webSpeech.stopSpeaking();
    webSpeech.stopListening();
    setChatError(null);
    setActiveTab('chat');
    setActiveConversationId(convId);
    try {
      localStorage.setItem(`${CONV_STORAGE_PREFIX}${activeProfileId}`, convId);
    } catch {
      // ignore
    }
    try {
      const res = await api.getMessages(activeProfileId, convId);
      setMessages(res.messages);
    } catch (err) {
      setChatError(err instanceof Error ? err.message : 'Could not load conversation.');
    }
  }

  function handleNewChat() {
    webSpeech.stopSpeaking();
    webSpeech.stopListening();
    setActiveConversationId(null);
    setMessages([]);
    setChatError(null);
    setActiveTab('chat');
    try {
      localStorage.removeItem(`${CONV_STORAGE_PREFIX}${activeProfileId}`);
    } catch {
      // ignore
    }
  }

  async function handleDeleteConversation(convId: string) {
    try {
      await api.deleteConversation(activeProfileId, convId);
      const nextList = conversations.filter((c) => c.id !== convId);
      setConversations(nextList);
      if (activeConversationId === convId) {
        handleNewChat();
      }
    } catch (err) {
      setChatError(err instanceof Error ? err.message : 'Could not delete conversation.');
    }
  }

  async function handleSendMessage(text: string) {
    setActiveTab('chat');
    setChatError(null);
    setSending(true);

    const optimisticUserId = `temp-user-${Date.now()}`;
    const streamingAssistantId = `stream-assistant-${Date.now()}`;
    const optimisticUser: ChatMessage = {
      id: optimisticUserId,
      conversationId: activeConversationId || 'pending',
      role: 'user',
      content: text,
      createdAt: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, optimisticUser]);

    let receivedMeta: {
      conversationId: string;
      corrections: ChatMessage['corrections'];
      movies: ChatMessage['movies'];
      spoilerProtected: boolean;
      spoilerSummary?: string;
      clarificationOptions?: ChatMessage['clarificationOptions'];
    } | null = null;
    let streamedText = '';
    let assistantInserted = false;
    let finished = false;

    try {
      await api.streamChatMessage(
        activeProfileId,
        {
          conversationId: activeConversationId ?? undefined,
          message: text,
        },
        {
          onMeta: (meta) => {
            receivedMeta = {
              conversationId: meta.conversation.id,
              corrections: meta.corrections,
              movies: meta.matchedMovies,
              spoilerProtected: meta.spoilerProtected,
              spoilerSummary: meta.spoilerSummary,
              clarificationOptions: meta.clarificationOptions,
            };
            setActiveConversationId(meta.conversation.id);
            try {
              localStorage.setItem(`${CONV_STORAGE_PREFIX}${activeProfileId}`, meta.conversation.id);
            } catch {
              // ignore
            }
            setMessages((prev) =>
              prev.map((m) => (m.id === optimisticUserId ? meta.userMessage : m))
            );
          },
          onDelta: (chunk) => {
            streamedText += chunk;
            if (!assistantInserted) {
              assistantInserted = true;
              const nextAssistant: ChatMessage = {
                id: streamingAssistantId,
                conversationId: receivedMeta?.conversationId || activeConversationId || 'pending',
                role: 'assistant',
                content: streamedText,
                createdAt: new Date().toISOString(),
                corrections: receivedMeta?.corrections,
                movies: receivedMeta?.movies,
                spoilerProtected: receivedMeta?.spoilerProtected,
                spoilerSummary: receivedMeta?.spoilerSummary,
                clarificationOptions: receivedMeta?.clarificationOptions,
              };
              setMessages((prev) => [...prev, nextAssistant]);
            } else {
              const snapshot = streamedText;
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === streamingAssistantId ? { ...m, content: snapshot } : m
                )
              );
            }
          },
          onDone: (done) => {
            finished = true;
            setMessages((prev) => {
              if (prev.some((m) => m.id === streamingAssistantId)) {
                return prev.map((m) =>
                  m.id === streamingAssistantId ? done.assistantMessage : m
                );
              }
              return [...prev, done.assistantMessage];
            });

            setConversations((prev) => [
              done.conversation,
              ...prev.filter((c) => c.id !== done.conversation.id),
            ]);

            if (webSpeech.autoSpeak && webSpeech.synthesisSupported) {
              webSpeech.speakMessage(done.assistantMessage.id, done.assistantMessage.content);
            }
          },
        }
      );

      if (!finished && streamedText.trim()) {
        // Fallback if stream closed cleanly without explicit done frame
        const convRes = await api.listConversations(activeProfileId);
        setConversations(convRes.conversations);
      }
    } catch (err) {
      if (!assistantInserted) {
        setMessages((prev) => prev.filter((m) => m.id !== optimisticUserId));
      } else {
        setMessages((prev) => prev.filter((m) => m.id !== streamingAssistantId));
      }
      setChatError(err instanceof Error ? err.message : 'Failed to reach CineMind AI.');
    } finally {
      setSending(false);
    }
  }

  async function handleCreateProfile(name: string) {
    const res = await api.createProfile(name);
    setProfiles((prev) => [...prev, res.profile]);
    setActiveProfileId(res.profile.id);
    setActiveConversationId(null);
    setMessages([]);
    setConversations([]);
  }

  async function handleUpdateSettings(updates: {
    name?: string;
    spoilerWarnings?: boolean;
    responseStyle?: UserProfile['responseStyle'];
  }) {
    const res = await api.updateMyProfile(activeProfileId, updates);
    setProfiles((prev) => prev.map((p) => (p.id === res.profile.id ? res.profile : p)));
  }

  function handleInspectMovie(movie: MovieRecord) {
    setSelectedMovie(movie);
  }

  function handleCompareMovie(movie: MovieRecord) {
    setActiveTab('chat');
    setPrefillText(`Compare ${movie.title} (${movie.year}) with `);
  }

  return (
    <div className="flex h-screen w-full flex-col overflow-hidden bg-[#15171e]">
      <TopNav
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onNewChat={handleNewChat}
        onOpenHistory={() => setHistoryOpen(true)}
        conversationCount={conversations.length}
      />

      <main className="min-h-0 flex-1">
        {activeTab === 'chat' && (
          <ChatView
            messages={messages}
            trendingMovies={trendingMovies}
            loadingTrending={loadingTrending}
            sending={sending}
            error={chatError}
            onSendMessage={handleSendMessage}
            onResetChat={handleNewChat}
            onOpenDiscover={() => setActiveTab('discover')}
            onOpenHistory={() => setHistoryOpen(true)}
            onInspectMovie={handleInspectMovie}
            prefillText={prefillText}
            onConsumePrefill={() => setPrefillText(null)}
            recognitionSupported={webSpeech.recognitionSupported}
            synthesisSupported={webSpeech.synthesisSupported}
            isListening={webSpeech.isListening}
            interimTranscript={webSpeech.interimTranscript}
            speechError={webSpeech.speechError}
            onToggleListening={webSpeech.toggleListening}
            speakingMessageId={webSpeech.speakingMessageId}
            onSpeakMessage={webSpeech.speakMessage}
            autoSpeak={webSpeech.autoSpeak}
            onToggleAutoSpeak={() => webSpeech.setAutoSpeak(!webSpeech.autoSpeak)}
          />
        )}

        {activeTab === 'discover' && (
          <Suspense fallback={<div className="hero-grid-surface h-full" />}>
            <DiscoverView onInspectMovie={handleInspectMovie} />
          </Suspense>
        )}

        {activeTab === 'quiz' && (
          <Suspense fallback={<div className="hero-grid-surface h-full" />}>
            <QuizView
              onAskInChat={(prompt) => {
                setActiveTab('chat');
                void handleSendMessage(prompt);
              }}
              onBackToChat={() => setActiveTab('chat')}
            />
          </Suspense>
        )}

        {activeTab === 'settings' && (
          <Suspense fallback={<div className="hero-grid-surface h-full" />}>
            <SettingsView
              profile={activeProfile}
              capabilities={capabilities}
              onUpdateSettings={handleUpdateSettings}
              autoSpeak={webSpeech.autoSpeak}
              onToggleAutoSpeak={() => webSpeech.setAutoSpeak(!webSpeech.autoSpeak)}
              recognitionSupported={webSpeech.recognitionSupported}
              synthesisSupported={webSpeech.synthesisSupported}
            />
          </Suspense>
        )}
      </main>

      <HistoryDrawer
        open={historyOpen}
        onClose={() => setHistoryOpen(false)}
        conversations={conversations}
        activeConversationId={activeConversationId}
        onSelectConversation={handleSelectConversation}
        onDeleteConversation={handleDeleteConversation}
        onNewChat={handleNewChat}
        onOpenQuiz={() => setActiveTab('quiz')}
        onOpenSettings={() => setActiveTab('settings')}
        profiles={profiles}
        activeProfile={activeProfile}
        onSwitchProfile={(id) => {
          webSpeech.stopSpeaking();
          webSpeech.stopListening();
          setActiveProfileId(id);
          setActiveTab('chat');
        }}
        onCreateProfile={handleCreateProfile}
      />

      <MovieModal
        movie={selectedMovie}
        onClose={() => setSelectedMovie(null)}
        onAskAbout={(prompt) => {
          setActiveTab('chat');
          void handleSendMessage(prompt);
        }}
        onCompare={handleCompareMovie}
      />
    </div>
  );
}
