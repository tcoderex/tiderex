import { useState, useCallback } from "react";
import CleanEditor from "./CleanEditor";
import FileExplorer from "./FileExplorer";
import TerminalPanel from "./TerminalPanel";
import { open } from "@tauri-apps/plugin-dialog";

function App() {
  const [projectRoot, setProjectRoot] = useState<string | null>(null);
  const [fileToOpen, setFileToOpen] = useState<string | null>(null);
  const [sidebarWidth] = useState(260);
  const [terminalVisible, setTerminalVisible] = useState(false);

  const handleFileSelect = useCallback((path: string) => {
    setFileToOpen(path);
  }, []);

  const openFolder = useCallback(async () => {
    try {
      const selected = await open({
        multiple: false,
        directory: true,
      });
      if (selected) {
        setProjectRoot(selected as string);
      }
    } catch (err) {
      console.error("Failed to open folder:", err);
    }
  }, []);

  const closeFolder = useCallback(() => {
    setProjectRoot(null);
  }, []);

  const toggleTerminal = useCallback(() => {
    setTerminalVisible((v) => !v);
  }, []);

  if (!projectRoot) {
    return (
      <div
        style={{
          height: "100vh",
          width: "100vw",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          gap: 24,
          background: "linear-gradient(180deg, #111 0%, #000 100%)",
        }}
      >
        <div style={{ fontSize: 48, color: "#ffffff", opacity: 0.9 }}>
          <svg width="48" height="48" viewBox="0 0 24 24" fill="currentColor">
            <path d="M12 2L2 12l10 10 10-10L12 2zm0 3.5l6.5 6.5-6.5 6.5L5.5 12 12 5.5z"/>
          </svg>
        </div>
        <h1 className="skyui-text" style={{ fontSize: 32, fontWeight: 400, margin: 0, color: "#ffffff", letterSpacing: "4px" }}>
          SYSTEM
        </h1>
        <p className="skyui-text" style={{ color: "#aaaaaa", fontSize: 16, margin: 0, letterSpacing: "2px" }}>
          OPEN FOLDER TO CONTINUE
        </p>
        <button
          onClick={openFolder}
          className="skyui-text skyui-border"
          style={{
            marginTop: 16,
            padding: "8px 32px",
            fontSize: 16,
            background: "transparent",
            color: "#aaaaaa",
            border: "1px solid rgba(255,255,255,0.2)",
            borderRadius: 0,
            cursor: "pointer",
            transition: "all 0.2s",
            display: "flex",
            alignItems: "center",
            gap: 8,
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
          <span>▶</span> SELECT FOLDER
        </button>
      </div>
    );
  }

  return (
    <div
      style={{
        height: "100vh",
        width: "100vw",
        display: "flex",
        flexDirection: "column",
        overflow: "hidden",
        background: "#000000",
      }}
    >
      <div style={{ display: "flex", flex: 1, minHeight: 0 }}>
        <div style={{ width: sidebarWidth, flexShrink: 0, borderRight: "1px solid rgba(255,255,255,0.1)", background: "rgba(255,255,255,0.02)" }}>
          <FileExplorer
            projectRoot={projectRoot}
            onFileSelect={handleFileSelect}
            onCloseFolder={closeFolder}
          />
        </div>
        <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column" }}>
          <CleanEditor openFilePath={fileToOpen} projectRoot={projectRoot} />
        </div>
      </div>
      <TerminalPanel
        projectRoot={projectRoot}
        visible={terminalVisible}
        onToggle={toggleTerminal}
      />
      {/* SkyUI Bottom status bar */}
      <div
        className="skyui-border"
        style={{
          height: 32,
          backgroundColor: "rgba(0,0,0,0.8)",
          borderTop: "1px solid rgba(255,255,255,0.1)",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "0 16px",
          flexShrink: 0,
          userSelect: "none",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          <button
            onClick={toggleTerminal}
            className="skyui-text"
            title={terminalVisible ? "Close Terminal" : "Open Terminal"}
            style={{
              background: "transparent",
              border: "none",
              color: terminalVisible ? "#ffffff" : "#aaaaaa",
              cursor: "pointer",
              fontSize: 14,
              padding: "4px 8px",
              display: "flex",
              alignItems: "center",
              gap: 8,
              transition: "all 0.2s",
            }}
            onMouseEnter={(e) => {
              (e.currentTarget as HTMLElement).style.color = "#ffffff";
            }}
            onMouseLeave={(e) => {
              if (!terminalVisible) (e.currentTarget as HTMLElement).style.color = "#aaaaaa";
            }}
          >
            <span style={{ fontSize: 10, color: terminalVisible ? "#ffffff" : "transparent" }}>▶</span>
            TERMINAL
          </button>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <span className="skyui-text" style={{ fontSize: 12, color: "#666666", letterSpacing: "2px" }}>
            SYSTEM
          </span>
        </div>
      </div>
    </div>
  );
}

export default App;
