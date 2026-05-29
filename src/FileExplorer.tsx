import { useState, useCallback, useEffect, useRef } from "react";
import { invoke } from "@tauri-apps/api/core";

interface FileEntry {
  name: string;
  path: string;
  is_dir: boolean;
}

const IGNORED_DIRS = new Set(["node_modules", ".git", "target", ".next", ".cache", "dist", "build", ".vscode"]);

function DirEntry({
  name,
  path,
  depth,
  onFileSelect,
}: {
  name: string;
  path: string;
  depth: number;
  onFileSelect: (path: string) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const [children, setChildren] = useState<FileEntry[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [hover, setHover] = useState(false);
  const mountedRef = useRef(true);

  useEffect(() => {
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const toggle = useCallback(async () => {
    if (expanded) {
      setExpanded(false);
      return;
    }
    if (children === null) {
      setLoading(true);
      try {
        const entries = await invoke<FileEntry[]>("list_directory", { path });
        const filtered = entries.filter(
          (e) => !(e.is_dir && IGNORED_DIRS.has(e.name))
        );
        if (mountedRef.current) {
          setChildren(filtered);
          setExpanded(true);
        }
      } catch {
        if (mountedRef.current) {
          setChildren([]);
          setExpanded(true);
        }
      } finally {
        if (mountedRef.current) setLoading(false);
      }
    } else {
      setExpanded(true);
    }
  }, [path, expanded, children]);

  return (
    <div>
      <div
        onClick={toggle}
        onMouseEnter={() => setHover(true)}
        onMouseLeave={() => setHover(false)}
        style={{
          display: "flex",
          alignItems: "center",
          gap: 8,
          padding: "4px 12px",
          paddingLeft: 12 + depth * 16,
          cursor: "pointer",
          userSelect: "none",
          color: hover || expanded ? "#ffffff" : "#aaaaaa",
          fontSize: 16,
          fontFamily: "'Roboto Condensed', sans-serif",
          textTransform: "uppercase",
          letterSpacing: "1px",
          background: hover ? "rgba(255,255,255,0.05)" : "transparent",
          transition: "all 0.15s",
        }}
      >
        <span style={{ width: 12, textAlign: "center", flexShrink: 0, fontSize: 10, color: hover || expanded ? "#ffffff" : "#666666" }}>
          {loading ? "..." : expanded ? "▼" : "▶"}
        </span>
        <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{name}</span>
      </div>
      {expanded && children && (
        <div>
          {children.map((child) =>
            child.is_dir ? (
              <DirEntry
                key={child.path}
                name={child.name}
                path={child.path}
                depth={depth + 1}
                onFileSelect={onFileSelect}
              />
            ) : (
              <FileEntryRow
                key={child.path}
                name={child.name}
                path={child.path}
                depth={depth + 1}
                onFileSelect={onFileSelect}
              />
            )
          )}
        </div>
      )}
    </div>
  );
}

function FileEntryRow({
  name,
  path,
  depth,
  onFileSelect,
}: {
  name: string;
  path: string;
  depth: number;
  onFileSelect: (path: string) => void;
}) {
  const [hover, setHover] = useState(false);
  const handleClick = useCallback(() => {
    onFileSelect(path);
  }, [path, onFileSelect]);

  return (
    <div
      onClick={handleClick}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      style={{
        display: "flex",
        alignItems: "center",
        gap: 8,
        padding: "4px 12px",
        paddingLeft: 12 + depth * 16 + 20,
        cursor: "pointer",
        userSelect: "none",
        color: hover ? "#ffffff" : "#888888",
        fontSize: 16,
        fontFamily: "'Roboto Condensed', sans-serif",
        textTransform: "uppercase",
        letterSpacing: "1px",
        background: hover ? "rgba(255,255,255,0.05)" : "transparent",
        transition: "all 0.15s",
      }}
    >
      <span style={{ flexShrink: 0, opacity: hover ? 1 : 0, fontSize: 10, color: "#ffffff", transition: "opacity 0.15s" }}>▶</span>
      <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{name}</span>
    </div>
  );
}

export default function FileExplorer({
  projectRoot,
  onFileSelect,
  onCloseFolder,
}: {
  projectRoot: string;
  onFileSelect: (path: string) => void;
  onCloseFolder: () => void;
}) {
  const rootName = projectRoot.split(/[/\\]/).pop() || projectRoot;

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        height: "100%",
        backgroundColor: "transparent",
        userSelect: "none",
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "12px 16px",
          borderBottom: "1px solid rgba(255,255,255,0.1)",
          backgroundColor: "rgba(0,0,0,0.4)",
        }}
      >
        <span className="skyui-text" style={{ fontSize: 18, color: "#ffffff", letterSpacing: "2px" }}>
          FILES
        </span>
        <button
          onClick={onCloseFolder}
          style={{
            background: "transparent",
            border: "none",
            color: "#888888",
            cursor: "pointer",
            fontSize: 14,
            transition: "all 0.2s",
          }}
          onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.color = "#ffffff"; }}
          onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.color = "#888888"; }}
        >
          ✕
        </button>
      </div>
      <div
        style={{
          padding: "8px 16px",
          borderBottom: "1px solid rgba(255,255,255,0.05)",
          backgroundColor: "rgba(255,255,255,0.02)",
        }}
      >
        <span className="skyui-text" style={{ color: "#aaaaaa", fontSize: 14, letterSpacing: "1px" }}>
          {rootName}
        </span>
      </div>
      <div style={{ flex: 1, overflowY: "auto", padding: "8px 0" }}>
        <DirEntry
          name={rootName}
          path={projectRoot}
          depth={0}
          onFileSelect={onFileSelect}
        />
      </div>
    </div>
  );
}
