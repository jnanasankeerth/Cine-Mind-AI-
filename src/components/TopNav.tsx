import { Compass, Gamepad2, History, Plus, Search, Settings } from 'lucide-react';

export type ActiveTab = 'chat' | 'discover' | 'quiz' | 'settings';

interface TopNavProps {
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  onNewChat: () => void;
  onOpenHistory: () => void;
  conversationCount: number;
}

export function TopNav({
  activeTab,
  onSelectTab,
  onNewChat,
  onOpenHistory,
  conversationCount,
}: TopNavProps) {
  return (
    <header className="flex h-16 shrink-0 items-center justify-between gap-4 border-b border-white/[0.08] bg-[#13151c]/95 px-4 sm:px-7 backdrop-blur-md">
      {/* Zone 1: Compact playful brand mark + single-line wordmark */}
      <button
        type="button"
        onClick={() => onSelectTab('chat')}
        className="flex items-center gap-2.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f062a2] rounded-md shrink-0 whitespace-nowrap"
      >
        <span className="flex h-6 w-6 items-center justify-center rounded-md bg-[#f062a2]" aria-hidden="true">
          <svg viewBox="0 0 24 24" className="h-4 w-4 text-[#13151c]" fill="currentColor">
            <rect x="6" y="8" width="3.5" height="2.6" rx="1" />
            <rect x="14.5" y="8" width="3.5" height="2.6" rx="1" />
            <path d="M7.5 14.5h9a1 1 0 0 1 0 2h-9a1 1 0 0 1 0-2Z" />
          </svg>
        </span>
        <span className="font-display text-lg font-bold tracking-tight text-white">
          cinemind
        </span>
      </button>

      {/* Zone 2: Clean single-line navigation links */}
      <nav aria-label="Main navigation" className="hidden sm:flex items-center gap-6 text-[13px] font-medium">
        <button
          type="button"
          onClick={() => onSelectTab('discover')}
          aria-current={activeTab === 'discover' ? 'page' : undefined}
          className={`inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
            activeTab === 'discover' ? 'text-[#f062a2]' : 'text-zinc-400 hover:text-white'
          }`}
        >
          <Compass className="h-3.5 w-3.5" />
          Explore
        </button>

        <button
          type="button"
          onClick={() => onSelectTab('quiz')}
          aria-current={activeTab === 'quiz' ? 'page' : undefined}
          className={`inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
            activeTab === 'quiz' ? 'text-[#f062a2]' : 'text-zinc-400 hover:text-white'
          }`}
        >
          <Gamepad2 className="h-3.5 w-3.5" />
          Quiz
        </button>

        <button
          type="button"
          onClick={onOpenHistory}
          className="inline-flex items-center gap-1.5 text-zinc-400 transition-colors hover:text-white whitespace-nowrap shrink-0"
        >
          <History className="h-3.5 w-3.5" />
          History{conversationCount > 0 ? ` (${conversationCount})` : ''}
        </button>

        <button
          type="button"
          onClick={() => onSelectTab('settings')}
          aria-current={activeTab === 'settings' ? 'page' : undefined}
          className={`inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
            activeTab === 'settings' ? 'text-[#f062a2]' : 'text-zinc-400 hover:text-white'
          }`}
        >
          <Settings className="h-3.5 w-3.5" />
          Settings
        </button>
      </nav>

      {/* Zone 3: Hot pink primary button + square search trigger matching reference */}
      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={onNewChat}
          className="inline-flex h-9 items-center gap-1.5 rounded-sm bg-[#f062a2] px-4 text-xs font-semibold text-[#13151c] transition-colors hover:bg-[#f47bb2] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f062a2] focus-visible:ring-offset-2 focus-visible:ring-offset-[#13151c] whitespace-nowrap shrink-0"
        >
          <Plus className="h-3.5 w-3.5 stroke-[2.5]" />
          New Chat
        </button>
        <button
          type="button"
          onClick={() => onSelectTab('quiz')}
          aria-label="Play movie quiz"
          title="Play movie quiz"
          className={`flex sm:hidden h-9 w-9 items-center justify-center rounded-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f062a2] ${
            activeTab === 'quiz'
              ? 'bg-[#5a57ea] text-white'
              : 'bg-[#252832] text-zinc-200 hover:bg-[#313544] hover:text-white'
          }`}
        >
          <Gamepad2 className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={() => onSelectTab('discover')}
          aria-label="Search movies"
          title="Search movies"
          className="flex h-9 w-9 items-center justify-center rounded-sm bg-[#252832] text-zinc-200 transition-colors hover:bg-[#313544] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f062a2]"
        >
          <Search className="h-4 w-4" />
        </button>
      </div>
    </header>
  );
}
