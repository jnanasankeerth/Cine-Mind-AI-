import { useEffect, useState } from 'react';
import type { SystemCapabilities, UserProfile } from '../shared/types';

interface SettingsViewProps {
  profile: UserProfile | null;
  capabilities: SystemCapabilities | null;
  onUpdateSettings: (updates: {
    name?: string;
    spoilerWarnings?: boolean;
    responseStyle?: UserProfile['responseStyle'];
  }) => Promise<void>;
  autoSpeak: boolean;
  onToggleAutoSpeak: () => void;
  recognitionSupported: boolean;
  synthesisSupported: boolean;
}

export function SettingsView({
  profile,
  capabilities,
  onUpdateSettings,
  autoSpeak,
  onToggleAutoSpeak,
  recognitionSupported,
  synthesisSupported,
}: SettingsViewProps) {
  const [name, setName] = useState(profile?.name ?? '');
  const [saving, setSaving] = useState(false);
  const [savedNote, setSavedNote] = useState(false);

  useEffect(() => {
    setName(profile?.name ?? '');
  }, [profile?.id, profile?.name]);

  async function handleRename(e: React.FormEvent) {
    e.preventDefault();
    if (!profile || name.trim().length < 2) return;
    setSaving(true);
    setSavedNote(false);
    try {
      await onUpdateSettings({ name: name.trim() });
      setSavedNote(true);
      setTimeout(() => setSavedNote(false), 2000);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="hero-grid-surface h-full overflow-y-auto px-4 sm:px-8 py-6">
      <div className="mx-auto max-w-3xl space-y-6 pb-8">
        <div className="space-y-1 border-b border-white/[0.08] pb-5">
          <h1 className="font-display text-3xl font-semibold tracking-tight text-white">
            Settings
          </h1>
          <p className="text-sm text-zinc-400">
            Configure spoiler protection, response tone, and your active viewer profile.
          </p>
        </div>

        {/* Profile name */}
        <section className="cinema-glass rounded-xl p-5 space-y-4">
          <h2 className="font-display text-base font-semibold text-white">Viewer Profile</h2>
          <form onSubmit={handleRename} className="flex flex-wrap gap-3">
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              aria-label="Profile display name"
              minLength={2}
              maxLength={40}
              className="flex-1 min-w-[200px] rounded-md border border-white/[0.1] bg-[#1d2028] px-3.5 py-2 text-sm text-white focus:border-[#f062a2] focus:outline-none"
            />
            <button
              type="submit"
              disabled={saving || !name.trim() || name.trim() === profile?.name}
              className="rounded-sm bg-[#f062a2] px-4 py-2 text-sm font-semibold text-[#13151c] transition-colors hover:bg-[#f47bb2] disabled:opacity-40 whitespace-nowrap"
            >
              Save Name
            </button>
          </form>
          {savedNote && <p className="text-xs text-emerald-300">Profile name updated.</p>}
        </section>

        {/* Conversation preferences */}
        <section className="cinema-glass rounded-xl p-5 space-y-5">
          <h2 className="font-display text-base font-semibold text-white">Chat Preferences</h2>

          <div className="flex items-center justify-between gap-4">
            <div className="space-y-0.5">
              <p className="text-sm font-medium text-zinc-100">Spoiler Warnings</p>
              <p className="text-xs text-zinc-400">
                Hide ending breakdowns behind a reveal button until you choose to read them.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={Boolean(profile?.spoilerWarnings)}
              aria-label="Toggle spoiler warnings"
              onClick={() => onUpdateSettings({ spoilerWarnings: !profile?.spoilerWarnings })}
              className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${
                profile?.spoilerWarnings ? 'bg-[#f062a2]' : 'bg-white/[0.14]'
              }`}
            >
              <span
                className={`absolute top-1 left-1 h-5 w-5 rounded-full bg-white transition-transform ${
                  profile?.spoilerWarnings ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          <div className="border-t border-white/[0.08] pt-4 space-y-3">
            <p className="text-sm font-medium text-zinc-100">Response Style</p>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: 'concise', label: 'Concise' },
                  { id: 'detailed', label: 'Detailed' },
                  { id: 'critic', label: 'Film Critic' },
                ] as const
              ).map((opt) => {
                const active = profile?.responseStyle === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onUpdateSettings({ responseStyle: opt.id })}
                    className={`rounded-md border px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                      active
                        ? 'border-[#5a57ea] bg-[#5a57ea]/25 text-white'
                        : 'border-white/[0.08] bg-[#1d2028] text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* Voice & Speech preferences */}
        <section className="cinema-glass rounded-xl p-5 space-y-4">
          <h2 className="font-display text-base font-semibold text-white">Voice & Speech</h2>

          <div className="flex items-center justify-between gap-4">
            <div className="space-y-0.5">
              <p className="text-sm font-medium text-zinc-100">Auto-speak AI Responses</p>
              <p className="text-xs text-zinc-400">
                Automatically read each new CineMind AI reply aloud using your browser’s speech voice.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={autoSpeak}
              aria-label="Toggle auto-speak AI responses"
              disabled={!synthesisSupported}
              onClick={onToggleAutoSpeak}
              className={`relative h-7 w-12 shrink-0 rounded-full transition-colors disabled:opacity-40 ${
                autoSpeak ? 'bg-[#5a57ea]' : 'bg-white/[0.14]'
              }`}
            >
              <span
                className={`absolute top-1 left-1 h-5 w-5 rounded-full bg-white transition-transform ${
                  autoSpeak ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          <dl className="divide-y divide-white/[0.06] border-t border-white/[0.08] pt-1 text-xs">
            <div className="flex items-center justify-between py-2.5 gap-4">
              <dt className="text-zinc-400">Voice Input (Speech Recognition)</dt>
              <dd className={recognitionSupported ? 'text-zinc-200' : 'text-zinc-500'}>
                {recognitionSupported ? 'Available in this browser' : 'Not supported in this browser'}
              </dd>
            </div>
            <div className="flex items-center justify-between py-2.5 gap-4">
              <dt className="text-zinc-400">Read Aloud (Speech Synthesis)</dt>
              <dd className={synthesisSupported ? 'text-zinc-200' : 'text-zinc-500'}>
                {synthesisSupported ? 'Available in this browser' : 'Not supported in this browser'}
              </dd>
            </div>
          </dl>
        </section>

        {/* Read-only environment summary */}
        {capabilities && (
          <section className="space-y-3 pt-2">
            <h2 className="font-display text-base font-semibold text-white">Platform Summary</h2>
            <dl className="divide-y divide-white/[0.06] border-t border-b border-white/[0.08] text-sm">
              <div className="flex items-center justify-between py-3 gap-4">
                <dt className="text-zinc-400">Orchestration</dt>
                <dd className="text-zinc-200 text-right">{capabilities.framework}</dd>
              </div>
              <div className="flex items-center justify-between py-3 gap-4">
                <dt className="text-zinc-400">AI Model</dt>
                <dd className="text-zinc-200 text-right">{capabilities.llmModel}</dd>
              </div>
              <div className="flex items-center justify-between py-3 gap-4">
                <dt className="text-zinc-400">Memory Store</dt>
                <dd className="text-zinc-200 text-right">{capabilities.database}</dd>
              </div>
              <div className="flex items-center justify-between py-3 gap-4">
                <dt className="text-zinc-400">Movie Data Source</dt>
                <dd className="text-zinc-200 text-right">
                  {capabilities.tmdbConfigured
                    ? 'TMDB API (Live) + Local Catalog'
                    : 'Curated English Movie Catalog'}
                </dd>
              </div>
            </dl>
          </section>
        )}

        {/* VS Code Export */}
        <section className="cinema-glass rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1 max-w-md">
            <h2 className="font-display text-base font-semibold text-white">Run Locally in VS Code</h2>
            <p className="text-xs leading-relaxed text-zinc-400">
              Download the clean VS Code project archive with launch configs, tasks, and setup guide. Copy{' '}
              <span className="font-mono text-zinc-200">.env.example</span> to{' '}
              <span className="font-mono text-zinc-200">.env</span> with your Gemini API key, then run{' '}
              <span className="font-mono text-zinc-200">npm install</span> and{' '}
              <span className="font-mono text-zinc-200">npm run dev</span>.
            </p>
          </div>
          <a
            href="/cinemind-ai-vscode.zip"
            download="cinemind-ai-vscode.zip"
            className="inline-flex h-9 items-center justify-center rounded-sm bg-[#f062a2] px-4 text-xs font-semibold text-[#13151c] transition-colors hover:bg-[#f47bb2] whitespace-nowrap shrink-0"
          >
            Download VS Code ZIP
          </a>
        </section>
      </div>
    </div>
  );
}
