import { useRef, useCallback } from "react";

// ── Types ──

export interface TabInputState {
  /** Current input buffer (what the user has typed since last Enter) */
  buffer: string;
  /** Command history for this tab */
  history: string[];
  /** Current position in history */
  historyIdx: number;
  /** Current suggestion text (the part after cursor) */
  suggestion: string;
  /** Current suggestion type (e.g. 'history' or 'command') */
  suggestionType: "history" | "command" | "none";
}

const HISTORY_KEY = "ultra-terminal-history-v2";
const MAX_HISTORY = 500;

const COMMON_COMMANDS = [
  "git status", "git add .", "git commit -m \"\"", "git push", "git pull",
  "npm install", "npm run dev", "npm run build", "npm start",
  "yarn", "yarn dev", "yarn build",
  "pnpm i", "pnpm dev", "pnpm build",
  "cargo build", "cargo run", "cargo test", "cargo check",
  "vite", "vite build", "vite dev",
  "node", "npx", "tsc", "rustc", "docker", "cd ..", "ls -la", "clear", "exit"
];

// ── Persistence helpers ──

function loadAllHistories(): Record<string, string[]> {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function persistHistories(histories: Record<string, string[]>) {
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(histories));
  } catch {
    /* quota exceeded — silently ignore */
  }
}

// ── Suggestion engine ──

/** Find the best suggestion based on history and common commands */
function bestSuggestion(input: string, history: string[]): { text: string; type: "history" | "command" | "none" } {
  if (!input || input.trim() === "") return { text: "", type: "none" };
  const lower = input.toLowerCase();

  // 1. Check history first (most relevant to user)
  for (let i = history.length - 1; i >= 0; i--) {
    const cmd = history[i];
    if (cmd.toLowerCase().startsWith(lower) && cmd !== input) {
      return { text: cmd.slice(input.length), type: "history" };
    }
  }

  // 2. Check common commands
  for (const cmd of COMMON_COMMANDS) {
    if (cmd.toLowerCase().startsWith(lower) && cmd !== input) {
      return { text: cmd.slice(input.length), type: "command" };
    }
  }

  return { text: "", type: "none" };
}

// ── Hook ──

export function useTerminalInput() {
  const tabStates = useRef<Map<number, TabInputState>>(new Map());
  const allHistories = useRef<Record<string, string[]>>(loadAllHistories());
  const persisted = useRef(false);

  // Flush to localStorage on unmount / interval
  if (!persisted.current) {
    persisted.current = true;
    const save = () => persistHistories(allHistories.current);
    window.addEventListener("beforeunload", save);
    setInterval(save, 30_000);
  }

  const ensure = useCallback((tabId: number): TabInputState => {
    let s = tabStates.current.get(tabId);
    if (!s) {
      const key = String(tabId);
      const history = allHistories.current[key] ?? [];
      s = { buffer: "", history, historyIdx: history.length, suggestion: "", suggestionType: "none" };
      tabStates.current.set(tabId, s);
    }
    return s;
  }, []);

  const updateSuggestion = (s: TabInputState) => {
    const sug = bestSuggestion(s.buffer, s.history);
    s.suggestion = sug.text;
    s.suggestionType = sug.type;
  };

  /** Process a character typed by the user. Returns what to inject into the shell (or null). */
  const handleChar = useCallback(
    (tabId: number, char: string): { inject?: string; accepted?: boolean } | null => {
      const s = ensure(tabId);

      // ── Enter ──
      if (char === "\r" || char === "\n") {
        const cmd = s.buffer.trim();
        if (cmd) {
          s.history.push(cmd);
          if (s.history.length > MAX_HISTORY) s.history.splice(0, s.history.length - MAX_HISTORY);
          const key = String(tabId);
          allHistories.current[key] = [...s.history];
        }
        s.historyIdx = s.history.length;
        s.buffer = "";
        s.suggestion = "";
        s.suggestionType = "none";
        return null; // let Enter pass through
      }

      // ── Tab (accept suggestion) ──
      if (char === "\t") {
        if (s.suggestion) {
          const inject = s.suggestion;
          s.buffer += inject;
          s.suggestion = "";
          s.suggestionType = "none";
          return { inject, accepted: true };
        }
        return null; // let Tab pass through
      }

      // ── Backspace ──
      if (char === "\x7f" || char === "\b") {
        s.buffer = s.buffer.slice(0, -1);
        updateSuggestion(s);
        return null;
      }

      // ── Printable or space ──
      if (char.length === 1 && char >= " ") {
        s.buffer += char;
        updateSuggestion(s);
        return null;
      }

      // ── Escape sequences and other control chars — leave alone ──
      return null;
    },
    [ensure]
  );

  /** Move up in history. Returns the buffer to display, or null (no change). */
  const historyUp = useCallback(
    (tabId: number): string | null => {
      const s = ensure(tabId);
      if (s.history.length === 0) return null;
      if (s.historyIdx > 0) {
        s.historyIdx--;
        s.buffer = s.history[s.historyIdx];
        updateSuggestion(s);
        return s.buffer;
      }
      return null;
    },
    [ensure]
  );

  /** Move down in history. Returns the buffer to display, or null (no change). */
  const historyDown = useCallback(
    (tabId: number): string | null => {
      const s = ensure(tabId);
      if (s.historyIdx < s.history.length - 1) {
        s.historyIdx++;
        s.buffer = s.history[s.historyIdx];
        updateSuggestion(s);
        return s.buffer;
      }
      // At end of history → clear
      if (s.historyIdx === s.history.length - 1) {
        s.historyIdx = s.history.length;
        s.buffer = "";
        s.suggestion = "";
        s.suggestionType = "none";
        return "";
      }
      return null;
    },
    [ensure]
  );

  const getSuggestion = useCallback(
    (tabId: number) => {
      const s = ensure(tabId);
      return { text: s.suggestion, type: s.suggestionType };
    },
    [ensure]
  );

  const getBuffer = useCallback(
    (tabId: number): string => ensure(tabId).buffer,
    [ensure]
  );

  const resetInput = useCallback((tabId: number) => {
    const s = tabStates.current.get(tabId);
    if (s) {
      s.buffer = "";
      s.suggestion = "";
      s.suggestionType = "none";
      s.historyIdx = s.history.length;
    }
  }, []);

  const removeTab = useCallback(
    (tabId: number) => {
      const s = tabStates.current.get(tabId);
      if (s) {
        const key = String(tabId);
        allHistories.current[key] = [...s.history];
        persistHistories(allHistories.current);
      }
      tabStates.current.delete(tabId);
    },
    []
  );

  const getHistory = useCallback(
    (tabId: number): string[] => ensure(tabId).history,
    [ensure]
  );

  const syncBuffer = useCallback(
    (tabId: number, content: string) => {
      const s = ensure(tabId);
      s.buffer = content;
      updateSuggestion(s);
    },
    [ensure]
  );

  return {
    handleChar,
    historyUp,
    historyDown,
    getSuggestion,
    getBuffer,
    resetInput,
    removeTab,
    getHistory,
    syncBuffer,
  };
}
