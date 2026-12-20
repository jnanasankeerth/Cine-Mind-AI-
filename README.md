# CineMind AI — Intelligent English Movie Chatbot (VS Code Ready)

CineMind AI is a full-stack AI chatbot specializing in English-language cinema. It combines **LangChain** prompt orchestration (`@langchain/core`), the **Gemini Interactions API** (`@google/genai` with fast `gemini-helium` streaming), **fuzzy spelling correction** with ambiguity detection, **SQLite persistent storage** (`node:sqlite`), **Web Speech API** voice input/output, and an optional **TMDB v3 API proxy**.

## Key Features

- **Fast Streaming AI Chat**: Server-side LangChain `ChatPromptTemplate` + `RunnableLambda` streaming `gemini-helium` (`thinking_level: "minimal"`) over Server-Sent Events (`/api/chat/stream`) with low latency.
- **Intelligent Spelling Correction**: Fuzzy matching resolves misspelled movie titles (`Avngers Endgam` → `Avengers: Endgame`, `Inseptiom` → `Inception`), directors (`Cristopher Nolen` → `Christopher Nolan`), and silent common question typos, while asking users to clarify when multiple titles match (`Avatar`).
- **Voice Input & Read-Aloud**: Browser-native Web Speech API microphone input (`SpeechRecognition`) and spoken AI replies (`SpeechSynthesis`) with `Listen`/`Stop` buttons and an auto-speak toggle.
- **Conversational Context & Profiles**: Persists separate conversations and background preferences per profile in SQLite via `X-User-Id` scoping.
- **Movie Discovery & Spoiler Protection**: Browse and search by title, actor, director, genre, or release year. Ending explanations stay hidden behind an expandable Spoiler Warning toggle.

## Project Structure

```text
├── .vscode/                        # Preconfigured VS Code settings, extensions, launch & tasks
├── server.ts                       # Express + Vite full-stack entry point (port 3000)
├── server/
│   ├── ai/langchainPipeline.ts     # LangChain prompt builder + Gemini Interactions API streaming
│   ├── database/db.ts              # SQLite schema & parameterized queries
│   ├── memory/memoryExtractor.ts   # Background preference extraction & retrieval
│   └── services/movieService.ts    # Optional TMDB v3 proxy + local English catalog
├── src/
│   ├── shared/                     # Fuzzy matching engine, movie catalog, types & tests
│   ├── utils/                      # Web Speech API helpers & tests
│   ├── hooks/useWebSpeech.ts       # React hook for voice input & read-aloud
│   ├── services/api.ts             # Typed REST & SSE streaming client
│   ├── components/                 # TopNav, ChatView, HistoryDrawer, DiscoverView, SettingsView, MovieModal
│   └── App.tsx                     # Root application shell
├── .env.example                    # Environment variable template (no secrets)
└── package.json                    # Cross-platform npm scripts
```

## Quick Start in VS Code

### Prerequisites
- **Node.js 22.5+** (recommended: Node 22 LTS — required for built-in `node:sqlite`)
- **npm 10+**
- **Visual Studio Code** (recommended extensions prompt automatically from `.vscode/extensions.json`)

### 1. Open Folder & Install Dependencies
Unzip the archive, open the folder in VS Code, open the integrated terminal (`Ctrl+\`` / `Cmd+\``), and run:

```bash
npm install
```

### 2. Add Your Gemini API Key
Get a key from [Google AI Studio](https://aistudio.google.com/apikey), then copy `.env.example` to `.env`:

**Windows (PowerShell):**
```powershell
Copy-Item .env.example .env
```

**macOS / Linux:**
```bash
cp .env.example .env
```

Open `.env` and set your key (keep `.env` private — it is ignored by `.gitignore`):

```env
GEMINI_API_KEY="YOUR_REAL_GEMINI_API_KEY"
TMDB_API_KEY=""               # Optional: live TMDB movie metadata & posters
DATABASE_PATH="./cinemind.db" # Optional: SQLite file location
PORT=3000                     # Optional: server port
```

### 3. Run in VS Code
Option A — Press **F5** and pick **Run CineMind AI (Dev)** (`.vscode/launch.json` loads `.env` automatically).

Option B — Run in the integrated terminal:
```bash
npm run dev
```

Open `http://localhost:3000` in Chrome or Edge (recommended for Web Speech API voice input).

## Available Scripts

| Command | Description |
| :--- | :--- |
| `npm run dev` | Start development server (Express + Vite) on port 3000 |
| `npm run build` | Build production frontend into `dist/` |
| `npm run start:prod` | Serve the production build cross-platform (Windows/macOS/Linux) |
| `npm run typecheck` | Run TypeScript type check (`tsc --noEmit`) |
| `npm test` | Run unit tests for fuzzy matching and speech utilities |
| `npm run clean` | Remove the `dist/` folder cross-platform |

## Troubleshooting

- **Node version error (`node:sqlite` not found):** Upgrade to Node.js 22 LTS (`node -v`).
- **AI replies fail with missing/invalid key:** Confirm `.env` is in the project root, has `GEMINI_API_KEY="..."` with no extra spaces, and restart `npm run dev`.
- **Voice input button disabled:** Web Speech API recognition requires Chrome, Edge, or a Chromium-based browser on `http://localhost:3000` or HTTPS.
