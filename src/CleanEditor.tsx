import { useEffect, useRef, useCallback, useState } from "react";
import { EditorState, StateEffect } from "@codemirror/state";
import {
  EditorView,
  keymap,
  drawSelection,
  lineNumbers,
  highlightActiveLine,
  highlightActiveLineGutter,
} from "@codemirror/view";
import { history, historyKeymap } from "@codemirror/commands";
import { syntaxHighlighting, HighlightStyle } from "@codemirror/language";
import { tags as t } from "@lezer/highlight";
import { javascript } from "@codemirror/lang-javascript";
import { json } from "@codemirror/lang-json";
import { css } from "@codemirror/lang-css";
import { html } from "@codemirror/lang-html";
import { markdown } from "@codemirror/lang-markdown";
import { open, save } from "@tauri-apps/plugin-dialog";
import { invoke } from "@tauri-apps/api/core";

// ── True SkyUI CodeMirror Theme (Minimalist Monochrome) ──
const skyuiTheme = EditorView.theme(
  {
    "&": {
      backgroundColor: "transparent",
      color: "#cccccc",
      height: "100%",
      fontSize: "14px",
    },
    ".cm-scroller": {
      fontFamily: "'Cascadia Code', 'JetBrains Mono', 'Fira Code', 'Consolas', monospace",
    },
    ".cm-content": {
      caretColor: "#ffffff",
      padding: "16px 0",
    },
    ".cm-cursor": {
      borderLeftColor: "#ffffff",
      borderLeftWidth: "2px",
    },
    "&.cm-focused .cm-cursor": {
      borderLeftColor: "#ffffff",
    },
    ".cm-selectionBackground, &.cm-focused .cm-selectionBackground": {
      backgroundColor: "rgba(255, 255, 255, 0.2)",
    },
    ".cm-activeLine": {
      backgroundColor: "rgba(255, 255, 255, 0.05)",
    },
    ".cm-gutters": {
      backgroundColor: "rgba(0,0,0,0.3)",
      borderRight: "1px solid rgba(255,255,255,0.1)",
      color: "#666666",
      minWidth: "44px",
    },
    ".cm-activeLineGutter": {
      backgroundColor: "rgba(255, 255, 255, 0.05)",
      color: "#ffffff",
    },
    ".cm-lineNumbers .cm-gutterElement": {
      padding: "0 8px 0 16px",
    },
  },
  { dark: true }
);

// SkyUI Syntax Highlighting
const skyuiHighlightStyle = HighlightStyle.define([
  { tag: t.keyword, color: "#ffffff", fontWeight: "bold" },
  { tag: [t.name, t.deleted, t.character, t.propertyName, t.macroName], color: "#cccccc" },
  { tag: [t.function(t.variableName), t.labelName], color: "#ffffff" },
  { tag: [t.color, t.constant(t.name), t.standard(t.name)], color: "#aaaaaa" },
  { tag: [t.definition(t.name), t.separator], color: "#cccccc" },
  { tag: [t.typeName, t.className, t.number, t.changed, t.annotation, t.modifier, t.self, t.namespace], color: "#eeeeee" },
  { tag: [t.operator, t.operatorKeyword, t.url, t.escape, t.regexp, t.link, t.special(t.string)], color: "#888888" },
  { tag: [t.meta, t.comment], color: "#555555", fontStyle: "italic" },
  { tag: t.strong, fontWeight: "bold" },
  { tag: t.emphasis, fontStyle: "italic" },
  { tag: t.strikethrough, textDecoration: "line-through" },
  { tag: t.heading, fontWeight: "bold", color: "#ffffff" },
  { tag: [t.atom, t.bool, t.special(t.variableName)], color: "#ffffff" },
  { tag: [t.processingInstruction, t.string, t.inserted], color: "#999999" },
  { tag: t.invalid, color: "#ff0000" },
]);

function detectLanguage(filename: string | null) {
  if (!filename) return null;
  const name = filename.toLowerCase();
  if (/\.(js|jsx|ts|tsx|mjs|cjs)$/.test(name)) return javascript();
  if (/\.json$/.test(name)) return json();
  if (/\.(css|scss|less)$/.test(name)) return css();
  if (/\.(html|htm|svg)$/.test(name)) return html();
  if (/\.(md|markdown)$/.test(name)) return markdown();
  return null;
}

const baseExtensions = [
  lineNumbers(),
  highlightActiveLine(),
  highlightActiveLineGutter(),
  drawSelection(),
  history(),
  syntaxHighlighting(skyuiHighlightStyle, { fallback: true }),
  skyuiTheme,
];

function InfoBar({
  fileName,
  cursor,
  onOpen,
}: {
  fileName: string;
  cursor: { line: number; col: number };
  onOpen: () => void;
}) {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        height: 48,
        padding: "0 24px",
        backgroundColor: "rgba(0,0,0,0.6)",
        borderBottom: "1px solid rgba(255,255,255,0.1)",
        flexShrink: 0,
        userSelect: "none",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
        <span style={{ color: "#ffffff", fontSize: 20, letterSpacing: "2px", fontFamily: "'Roboto Condensed', sans-serif", textTransform: "uppercase" }}>
          {fileName}
        </span>
      </div>
      <div style={{ display: "flex", gap: 24, alignItems: "center" }}>
        <span className="skyui-text" style={{ color: "#888888", fontSize: 14 }}>
          LN {cursor.line} &nbsp; COL {cursor.col}
        </span>
        <button
          onClick={onOpen}
          className="skyui-text"
          style={{
            background: "transparent",
            border: "1px solid rgba(255,255,255,0.2)",
            color: "#aaaaaa",
            padding: "4px 16px",
            fontSize: 14,
            cursor: "pointer",
            transition: "all 0.2s",
          }}
          onMouseEnter={(e) => {
            (e.currentTarget as HTMLElement).style.background = "rgba(255,255,255,0.1)";
            (e.currentTarget as HTMLElement).style.color = "#ffffff";
          }}
          onMouseLeave={(e) => {
            (e.currentTarget as HTMLElement).style.background = "transparent";
            (e.currentTarget as HTMLElement).style.color = "#aaaaaa";
          }}
        >
          OPEN
        </button>
      </div>
    </div>
  );
}

function Toast({ message, type }: { message: string; type: "error" | "success" }) {
  return (
    <div
      className="skyui-text"
      style={{
        position: "fixed",
        top: 48,
        left: 48,
        background: "rgba(0, 0, 0, 0.8)",
        color: type === "error" ? "#ff4444" : "#ffffff",
        border: "1px solid rgba(255,255,255,0.2)",
        padding: "8px 24px",
        fontSize: 16,
        letterSpacing: "1px",
        zIndex: 1000,
        boxShadow: "0 4px 20px rgba(0,0,0,0.8)",
        pointerEvents: "none",
        animation: "fadeIn 0.3s ease-out",
        display: "flex",
        alignItems: "center",
        gap: 12,
      }}
    >
      <style>{`@keyframes fadeIn { from { opacity: 0; transform: translateX(-20px); } to { opacity: 1; transform: translateX(0); } }`}</style>
      <span style={{ fontSize: 10, color: type === "error" ? "#ff4444" : "#ffffff" }}>▶</span>
      {message}
    </div>
  );
}

export default function CleanEditor({ openFilePath, projectRoot }: { openFilePath?: string | null; projectRoot?: string | null }) {
  const editorRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView | null>(null);
  const currentPathRef = useRef<string | null>(null);
  const pendingOpenRef = useRef<string | null>(null);
  const [cursor, setCursor] = useState({ line: 1, col: 1 });
  const [, forceUpdate] = useState(0);
  const [toast, setToast] = useState<{ message: string; type: "error" | "success" } | null>(null);

  const showToast = useCallback((message: string, type: "error" | "success") => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 4000);
  }, []);

  const refresh = () => forceUpdate((n) => n + 1);

  const updateCursor = useCallback((view: EditorView) => {
    const pos = view.state.selection.main.head;
    const line = view.state.doc.lineAt(pos);
    setCursor({ line: line.number, col: pos - line.from + 1 });
  }, []);

  const openFileByPath = useCallback(async (path: string) => {
    try {
      const content = await invoke<string>("read_file", { path });
      currentPathRef.current = path;
      refresh();

      if (viewRef.current) {
        const lang = detectLanguage(path);
        const langExt = lang ? [lang] : [];
        viewRef.current.dispatch({
          changes: {
            from: 0,
            to: viewRef.current.state.doc.length,
            insert: content,
          },
          effects: StateEffect.reconfigure.of([
            ...baseExtensions,
            ...langExt,
            keymap.of([
              ...historyKeymap,
              { key: "Mod-s", run: () => { saveFile(); return true; } },
              { key: "Mod-Shift-s", run: () => { saveFileAs(); return true; } },
              { key: "Mod-o", run: () => { openFile(); return true; } },
            ]),
          ]),
        });
        updateCursor(viewRef.current);
      }
      showToast(`${path.split(/[/\\]/).pop()} OPENED`, "success");
    } catch (err) {
      showToast(`ERROR OPENING FILE`, "error");
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const openFile = useCallback(async () => {
    try {
      const selected = await open({
        multiple: false,
        defaultPath: projectRoot || undefined,
        filters: [
          { name: "All Files", extensions: ["*"] },
        ],
      });
      if (!selected) return;
      await openFileByPath(selected as string);
    } catch (err) {
      showToast(`ERROR OPENING FILE`, "error");
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const saveFile = useCallback(async () => {
    if (!viewRef.current) return;
    const content = viewRef.current.state.doc.toString();

    try {
      let path = currentPathRef.current;
      if (!path) {
        const selected = await save({
          filters: [{ name: "All Files", extensions: ["*"] }],
        });
        if (!selected) return;
        path = selected;
        currentPathRef.current = path;
        refresh();
      }

      await invoke("save_file", { path, content });
      showToast(`${path.split(/[/\\]/).pop()} SAVED`, "success");
    } catch (err) {
      showToast(`ERROR SAVING FILE`, "error");
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const saveFileAs = useCallback(async () => {
    if (!viewRef.current) return;
    const content = viewRef.current.state.doc.toString();

    try {
      const selected = await save({
        filters: [{ name: "All Files", extensions: ["*"] }],
      });
      if (!selected) return;
      currentPathRef.current = selected;
      refresh();
      await invoke("save_file", { path: selected, content });
      showToast(`${selected.split(/[/\\]/).pop()} SAVED`, "success");
    } catch (err) {
      showToast(`ERROR SAVING FILE`, "error");
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!editorRef.current) return;

    const startState = EditorState.create({
      doc: [
        "// SKYUI EDITOR",
        "// CTRL+O: OPEN FILE",
        "// CTRL+S: SAVE FILE",
        "",
      ].join("\n"),
      extensions: [
        ...baseExtensions,
        keymap.of([
          ...historyKeymap,
          { key: "Mod-s", run: () => { saveFile(); return true; } },
          { key: "Mod-Shift-s", run: () => { saveFileAs(); return true; } },
          { key: "Mod-o", run: () => { openFile(); return true; } },
        ]),
      ],
    });

    const view = new EditorView({
      state: startState,
      parent: editorRef.current,
      dispatch: (tr) => {
        view.update([tr]);
        if (tr.selection || tr.docChanged) {
          updateCursor(view);
        }
      },
    });

    viewRef.current = view;
    updateCursor(view);

    if (pendingOpenRef.current) {
      openFileByPath(pendingOpenRef.current);
      pendingOpenRef.current = null;
    }

    return () => {
      view.destroy();
      viewRef.current = null;
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (openFilePath) {
      if (viewRef.current) {
        openFileByPath(openFilePath);
      } else {
        pendingOpenRef.current = openFilePath;
      }
    }
  }, [openFilePath]); // eslint-disable-line react-hooks/exhaustive-deps

  const fileName = currentPathRef.current
    ? currentPathRef.current.split(/[/\\]/).pop()!
    : "UNTITLED";

  return (
    <div style={{ height: "100%", width: "100%", display: "flex", flexDirection: "column", backgroundColor: "transparent" }}>
      <InfoBar fileName={fileName} cursor={cursor} onOpen={openFile} />
      <div ref={editorRef} style={{ flex: 1, overflow: "auto" }} />
      {toast && <Toast message={toast.message} type={toast.type} />}
    </div>
  );
}
