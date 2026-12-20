import { useEffect, useId, useState } from 'react';
import { Gamepad2, MessageSquare, Plus, Settings, Trash2, UserPlus, X } from 'lucide-react';
import type { ConversationSummary, UserProfile } from '../shared/types';

interface HistoryDrawerProps {
  open: boolean;
  onClose: () => void;
  conversations: ConversationSummary[];
  activeConversationId: string | null;
  onSelectConversation: (id: string) => void;
  onDeleteConversation: (id: string) => void;
  onNewChat: () => void;
  onOpenQuiz: () => void;
  onOpenSettings: () => void;
  profiles: UserProfile[];
  activeProfile: UserProfile | null;
  onSwitchProfile: (id: string) => void;
  onCreateProfile: (name: string) => Promise<void>;
}

export function HistoryDrawer({
  open,
  onClose,
  conversations,
  activeConversationId,
  onSelectConversation,
  onDeleteConversation,
  onNewChat,
  onOpenQuiz,
  onOpenSettings,
  profiles,
  activeProfile,
  onSwitchProfile,
  onCreateProfile,
}: HistoryDrawerProps) {
  const selectId = useId();
  const [creatingProfile, setCreatingProfile] = useState(false);
  const [newProfileName, setNewProfileName] = useState('');

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  async function handleProfileSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = newProfileName.trim();
    if (trimmed.length < 2) return;
    await onCreateProfile(trimmed);
    setNewProfileName('');
    setCreatingProfile(false);
  }

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/65 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Conversation history"
      onClick={onClose}
    >
      <aside
        className="flex h-full w-full max-w-[320px] flex-col border-l border-white/[0.09] bg-[#13151c] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-white/[0.08] px-5 py-4">
          <h2 className="font-display text-base font-semibold text-white">Chat History</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close history"
            className="flex h-8 w-8 items-center justify-center rounded-md text-zinc-400 hover:bg-white/[0.08] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-4 border-b border-white/[0.06] space-y-2">
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => {
                onNewChat();
                onClose();
              }}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-sm bg-[#f062a2] px-3 py-2 text-xs font-semibold text-[#13151c] hover:bg-[#f47bb2] transition-colors whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5 stroke-[2.5]" />
              New Chat
            </button>
            <button
              type="button"
              onClick={() => {
                onOpenSettings();
                onClose();
              }}
              aria-label="Open settings"
              className="flex items-center justify-center gap-1.5 rounded-sm border border-white/[0.1] bg-[#1d2028] px-3 py-2 text-xs font-medium text-zinc-200 hover:bg-[#272b36] transition-colors whitespace-nowrap"
            >
              <Settings className="h-3.5 w-3.5" />
              Settings
            </button>
          </div>
          <button
            type="button"
            onClick={() => {
              onOpenQuiz();
              onClose();
            }}
            className="flex w-full items-center justify-center gap-1.5 rounded-sm border border-[#5a57ea]/45 bg-[#5a57ea]/18 px-3 py-2 text-xs font-medium text-[#e0e7ff] hover:bg-[#5a57ea]/30 transition-colors whitespace-nowrap"
          >
            <Gamepad2 className="h-3.5 w-3.5" />
            Movie Trivia Quiz
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-3 py-3">
          {conversations.length === 0 ? (
            <div className="px-3 py-10 text-center space-y-2">
              <MessageSquare className="mx-auto h-6 w-6 text-zinc-600" />
              <p className="text-xs text-zinc-500">
                Your chats for this profile will appear here.
              </p>
            </div>
          ) : (
            <ul className="space-y-1">
              {conversations.map((conv) => {
                const selected = conv.id === activeConversationId;
                return (
                  <li key={conv.id} className="group flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        onSelectConversation(conv.id);
                        onClose();
                      }}
                      className={`flex-1 min-w-0 rounded-lg px-3 py-2.5 text-left transition-colors ${
                        selected
                          ? 'bg-[#5a57ea]/25 text-white'
                          : 'text-zinc-300 hover:bg-white/[0.05] hover:text-white'
                      }`}
                    >
                      <p className="truncate text-sm font-medium">{conv.title}</p>
                      <p className="truncate text-[11px] font-mono tabular-nums text-zinc-500 mt-0.5">
                        {conv.messageCount} {conv.messageCount === 1 ? 'message' : 'messages'}
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteConversation(conv.id)}
                      aria-label={`Delete conversation ${conv.title}`}
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-zinc-500 transition-colors hover:bg-white/[0.08] hover:text-[#f062a2]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Profile switcher */}
        <div className="border-t border-white/[0.08] p-4 space-y-2.5 bg-[#101218]">
          <div className="flex items-center justify-between">
            <label htmlFor={selectId} className="text-xs font-medium text-zinc-400">
              Active Profile
            </label>
            <button
              type="button"
              onClick={() => setCreatingProfile((prev) => !prev)}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#f062a2] hover:text-white transition-colors whitespace-nowrap"
            >
              <UserPlus className="h-3.5 w-3.5" />
              New Profile
            </button>
          </div>

          <select
            id={selectId}
            value={activeProfile?.id ?? ''}
            onChange={(e) => onSwitchProfile(e.target.value)}
            className="w-full rounded-md border border-white/[0.1] bg-[#1d2028] px-3 py-2 text-sm text-zinc-100 focus:border-[#f062a2] focus:outline-none"
          >
            {profiles.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>

          {creatingProfile && (
            <form onSubmit={handleProfileSubmit} className="flex gap-1.5">
              <input
                type="text"
                value={newProfileName}
                onChange={(e) => setNewProfileName(e.target.value)}
                placeholder="Profile name"
                aria-label="New profile name"
                maxLength={40}
                className="min-w-0 flex-1 rounded-md border border-white/[0.1] bg-[#1d2028] px-2.5 py-1.5 text-xs text-white placeholder:text-zinc-500 focus:border-[#f062a2] focus:outline-none"
              />
              <button
                type="submit"
                className="rounded-md bg-[#5a57ea] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#4c49d8] whitespace-nowrap shrink-0"
              >
                Add
              </button>
            </form>
          )}
        </div>
      </aside>
    </div>
  );
}
