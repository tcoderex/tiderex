use serde::Serialize;
use std::fs;
use std::path::PathBuf;
use std::process::Command;
use std::os::windows::process::CommandExt;

// ── Data structures ──

#[derive(Serialize)]
struct FileEntry {
    name: String,
    path: String,
    is_dir: bool,
}

// ── Terminal REPL commands ──

#[tauri::command]
fn execute_command(working_dir: String, command: String) -> Result<String, String> {
    let output = Command::new("powershell.exe")
        .arg("-NoProfile")
        .arg("-Command")
        .arg(&command)
        .current_dir(&working_dir)
        .creation_flags(0x08000000) // CREATE_NO_WINDOW
        .output()
        .map_err(|e| format!("Failed to spawn command: {}", e))?;

    let stdout = String::from_utf8_lossy(&output.stdout).to_string();
    let stderr = String::from_utf8_lossy(&output.stderr).to_string();

    let mut result = String::new();
    if !stdout.is_empty() {
        result.push_str(&stdout);
    }
    if !stderr.is_empty() {
        if !result.is_empty() && !result.ends_with("\n") {
            result.push_str("\r\n");
        }
        result.push_str(&stderr);
    }

    Ok(result)
}

#[tauri::command]
fn resolve_path(current_dir: String, target_dir: String) -> Result<String, String> {
    let mut path = PathBuf::from(current_dir);
    path.push(&target_dir);
    
    if path.exists() && path.is_dir() {
        if let Ok(c) = path.canonicalize() {
            let mut s = c.to_string_lossy().to_string();
            // Windows canonicalize adds \\?\ prefix to paths, let's strip it for cleaner UI
            if s.starts_with(r"\\?\") {
                s = s[4..].to_string();
            }
            Ok(s)
        } else {
            Ok(path.to_string_lossy().to_string())
        }
    } else {
        Err(format!("Directory does not exist: {}", target_dir))
    }
}

// ── File commands ──

#[tauri::command]
fn read_file(path: String) -> Result<String, String> {
    fs::read_to_string(&path).map_err(|e| format!("Failed to read file: {}", e))
}

#[tauri::command]
fn save_file(path: String, content: String) -> Result<(), String> {
    fs::write(&path, &content).map_err(|e| format!("Failed to save file: {}", e))
}

#[tauri::command]
fn list_directory(path: String) -> Result<Vec<FileEntry>, String> {
    let entries = fs::read_dir(&path).map_err(|e| format!("Failed to read directory: {}", e))?;
    let mut files = Vec::new();
    for entry in entries {
        let entry = entry.map_err(|e| format!("Failed to read entry: {}", e))?;
        let metadata = entry.metadata().map_err(|e| format!("Failed to read metadata: {}", e))?;
        files.push(FileEntry {
            name: entry.file_name().to_string_lossy().to_string(),
            path: entry.path().to_string_lossy().to_string(),
            is_dir: metadata.is_dir(),
        });
    }
    files.sort_by(|a, b| b.is_dir.cmp(&a.is_dir).then(a.name.cmp(&b.name)));
    Ok(files)
}

// ── App entry ──

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![
            read_file,
            save_file,
            list_directory,
            execute_command,
            resolve_path
        ])
        .run(tauri::generate_context!())
        .expect("error while building tauri application");
}
