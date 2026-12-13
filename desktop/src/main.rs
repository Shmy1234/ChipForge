#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use serde_json::{json, Value};
use std::sync::Mutex;
use tauri::{AppHandle, State};
use tauri_plugin_shell::ShellExt;

#[derive(Default)]
struct Workbench {
    token: Mutex<String>,
    runs: Mutex<Vec<Value>>,
}

const HOST: &str = match option_env!("CHIPFORGE_URL") {
    Some(url) => url,
    None => "http://localhost:3169",
};

#[tauri::command]
fn host() -> &'static str {
    HOST
}

#[tauri::command]
async fn simulate(
    app: AppHandle,
    state: State<'_, Workbench>,
    seed: u32,
) -> Result<Vec<Value>, String> {
    let output = app
        .shell()
        .sidecar("engine")
        .map_err(|e| e.to_string())?
        .arg(seed.to_string())
        .output()
        .await
        .map_err(|e| e.to_string())?;
    if !output.status.success() {
        return Err("Simulation failed. Check the installed engine.".into());
    }
    let runs: Vec<Value> = serde_json::from_slice(&output.stdout).map_err(|e| e.to_string())?;
    *state.runs.lock().unwrap() = runs.clone();
    Ok(runs)
}

async fn send(body: Value) -> Result<Value, String> {
    if !HOST.starts_with("https://") && HOST != "http://localhost:3169" {
        return Err("Configure an HTTPS site.".into());
    }
    reqwest::Client::new()
        .post(format!("{HOST}/api/device"))
        .json(&body)
        .send()
        .await
        .map_err(|_| "Cannot reach ChipForge. Check your connection.")?
        .error_for_status()
        .map_err(|_| "Request rejected. Get a fresh code in Settings.")?
        .json()
        .await
        .map_err(|_| "Invalid response. Try again.".into())
}

#[tauri::command]
async fn connect(state: State<'_, Workbench>, code: String) -> Result<String, String> {
    let response = send(json!({"code":code})).await?;
    *state.token.lock().unwrap() = response["token"].as_str().ok_or("Invalid code")?.into();
    Ok(response["email"].as_str().unwrap_or_default().into())
}

#[tauri::command]
async fn push(state: State<'_, Workbench>, id: String) -> Result<(), String> {
    let token = state.token.lock().unwrap().clone();
    let run = state
        .runs
        .lock()
        .unwrap()
        .iter()
        .find(|r| r["id"] == id)
        .cloned()
        .ok_or("Run again first.")?;
    send(json!({"token":token,"run":run})).await?;
    Ok(())
}

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_shell::init())
        .manage(Workbench::default())
        .invoke_handler(tauri::generate_handler![simulate, host, connect, push])
        .run(tauri::generate_context!())
        .expect("ChipForge startup failed");
}
