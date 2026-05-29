import { useState, useRef, useEffect, useCallback } from "react";
import { invoke } from "@tauri-apps/api/core";

interface HistoryItem {
  id: number;
  type: "input" | "output" | "error";
  text: string;
  cwd?: string;
}

export default function TerminalPanel({ projectRoot, visible, onToggle }: { projectRoot: string, visible: boolean, onToggle: () => void }) {
  const [cwd, setCwd] = useState(projectRoot);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [input, setInput] = useState("");
  const [cmdHistory, setCmdHistory] = useState<string[]>([]);
  const [historyIdx, setHistoryIdx] = useState(-1);
  const [isExecuting, setIsExecuting] = useState(false);
  const [panelHeight, setPanelHeight] = useState(300);
  const [isDragging, setIsDragging] = useState(false);

  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const nextId = useRef(0);

  // Focus input when clicking anywhere on the terminal body
  const focusInput = () => {
    if (visible) inputRef.current?.focus();
  };

  useEffect(() => {
    if (visible) {
      setTimeout(focusInput, 50);
    }
  }, [visible]);

  // Auto-scroll to bottom when history changes
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "auto" });
  }, [history]);

  const addHistory = (type: "input" | "output" | "error", text: string, currentCwd?: string) => {
    setHistory(prev => [...prev, { id: nextId.current++, type, text, cwd: currentCwd }]);
  };

  const executeCommand = async () => {
    const cmd = input.trim();
    if (!cmd) return;

    addHistory("input", cmd, cwd);
    setInput("");
    
    // Add to command history for up/down arrows
    setCmdHistory(prev => {
      const filtered = prev.filter(c => c !== cmd);
      return [...filtered, cmd].slice(-100);
    });
    setHistoryIdx(-1);

    if (cmd.toLowerCase() === "clear" || cmd.toLowerCase() === "cls") {
      setHistory([]);
      return;
    }

    setIsExecuting(true);

    try {
      if (cmd.startsWith("cd ") || cmd === "cd") {
        const target = cmd.substring(3).trim();
        if (target) {
          const newCwd = await invoke<string>("resolve_path", { currentDir: cwd, targetDir: target });
          setCwd(newCwd);
        } else {
          // If just `cd`, do nothing or go to projectRoot
          setCwd(projectRoot);
        }
      } else {
        const output = await invoke<string>("execute_command", { workingDir: cwd, command: cmd });
        if (output) {
          addHistory("output", output);
        }
      }
    } catch (err: any) {
      addHistory("error", err.toString());
    } finally {
      setIsExecuting(false);
      setTimeout(focusInput, 10);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      e.preventDefault();
      executeCommand();
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (cmdHistory.length > 0) {
        const newIdx = historyIdx < 0 ? cmdHistory.length - 1 : Math.max(0, historyIdx - 1);
        setHistoryIdx(newIdx);
        setInput(cmdHistory[newIdx]);
      }
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      if (historyIdx >= 0) {
        const newIdx = historyIdx + 1;
        if (newIdx >= cmdHistory.length) {
          setHistoryIdx(-1);
          setInput("");
        } else {
          setHistoryIdx(newIdx);
          setInput(cmdHistory[newIdx]);
        }
      }
    }
  };

  const dragRef = useRef(false);
  const dragStartRef = useRef({ y: 0, height: 300 });

  const onDragStart = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    dragRef.current = true;
    setIsDragging(true);
    dragStartRef.current = { y: e.clientY, height: panelHeight };

    const onMove = (ev: MouseEvent) => {
      if (!dragRef.current) return;
      setPanelHeight(Math.max(100, Math.min(800, dragStartRef.current.height + (dragStartRef.current.y - ev.clientY))));
    };

    const onUp = () => {
      dragRef.current = false;
      setIsDragging(false);
      document.removeEventListener("mousemove", onMove);
      document.removeEventListener("mouseup", onUp);
    };

    document.addEventListener("mousemove", onMove);
    document.addEventListener("mouseup", onUp);
  }, [panelHeight]);

  if (!visible) return <div style={{ height: 0, overflow: "hidden", flexShrink: 0 }} />;

  return (
    <div
      style={{
        height: panelHeight, minHeight: 100, overflow: "hidden", flexShrink: 0, position: "relative",
        backgroundColor: "rgba(0,0,0,0.85)",
        borderTop: "1px solid rgba(255,255,255,0.1)", display: "flex", flexDirection: "column",
      }}
      onClick={focusInput}
    >
      <div onMouseDown={onDragStart} style={{ position: "absolute", top: -3, left: 0, right: 0, height: 6, cursor: "row-resize", zIndex: 10 }}>
        <div style={{ position: "absolute", left: "50%", top: "50%", transform: "translate(-50%, -50%)", width: 48, height: 2, backgroundColor: isDragging ? "#ffffff" : "transparent", transition: "background-color 0.2s" }} />
      </div>

      {/* ── SkyUI Header (Minimal) ── */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", height: 36, backgroundColor: "rgba(0,0,0,0.4)", borderBottom: "1px solid rgba(255,255,255,0.1)", padding: "0 16px" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, height: "100%", userSelect: "none" }}>
          <span style={{ fontSize: 16, fontFamily: "'Roboto Condensed', sans-serif", color: "#ffffff", textTransform: "uppercase", letterSpacing: "1px" }}>
            CONSOLE
          </span>
        </div>
        <button onClick={onToggle} title="Close Console" style={{ background: "transparent", border: "none", color: "#aaaaaa", cursor: "pointer", fontSize: 16, fontFamily: "'Roboto Condensed', sans-serif", transition: "color 0.2s" }} onMouseEnter={(e) => (e.currentTarget.style.color = "#ffffff")} onMouseLeave={(e) => (e.currentTarget.style.color = "#aaaaaa")}>
          ✕
        </button>
      </div>

      {/* ── Terminal Area (React REPL) ── */}
      <div style={{ flex: 1, overflowY: "auto", padding: "16px", fontFamily: "'Cascadia Code', 'JetBrains Mono', 'Fira Code', 'Consolas', monospace", fontSize: 14 }}>
        
        {history.map((item) => (
          <div key={item.id} style={{ marginBottom: item.type === "input" ? 4 : 12, wordBreak: "break-all", whiteSpace: "pre-wrap" }}>
            {item.type === "input" && (
              <div style={{ color: "#ffffff", display: "flex", gap: 8 }}>
                <span style={{ color: "#888888", userSelect: "none" }}>{item.cwd}&gt;</span>
                <span>{item.text}</span>
              </div>
            )}
            {item.type === "output" && (
              <div style={{ color: "#cccccc" }}>{item.text}</div>
            )}
            {item.type === "error" && (
              <div style={{ color: "#ff4444" }}>{item.text}</div>
            )}
          </div>
        ))}

        <div style={{ display: "flex", gap: 8, alignItems: "flex-start", opacity: isExecuting ? 0.5 : 1 }}>
          <span style={{ color: "#888888", userSelect: "none", whiteSpace: "nowrap" }}>{cwd}&gt;</span>
          <input
            ref={inputRef}
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            disabled={isExecuting}
            spellCheck={false}
            autoComplete="off"
            style={{
              flex: 1,
              background: "transparent",
              border: "none",
              color: "#ffffff",
              fontSize: "inherit",
              fontFamily: "inherit",
              outline: "none",
              padding: 0,
              margin: 0,
            }}
          />
        </div>
        <div ref={bottomRef} />
      </div>
    </div>
  );
}
