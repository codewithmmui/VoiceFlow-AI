#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use tauri::{AppHandle, Manager, Url, WebviewUrl, WebviewWindowBuilder};

fn workspace_url(origin: &str) -> Result<Url, String> {
    if origin.len() > 240 {
        return Err("The workspace URL is too long.".into());
    }
    let mut url = Url::parse(origin).map_err(|_| "Enter a valid workspace URL.")?;
    let loopback = matches!(url.host_str(), Some("localhost" | "127.0.0.1" | "[::1]"));
    if (url.scheme() != "https" && !(url.scheme() == "http" && loopback))
        || url.host_str().is_none()
        || !url.username().is_empty()
        || url.password().is_some()
        || url.query().is_some()
        || url.fragment().is_some()
        || url.path() != "/"
    {
        return Err("Enter an HTTPS workspace origin or a localhost URL.".into());
    }
    url.set_path("/studio");
    Ok(url)
}

#[tauri::command]
fn open_workspace(app: AppHandle, origin: String) -> Result<(), String> {
    let url = workspace_url(origin.trim())?;
    if let Some(existing) = app.get_webview_window("workspace") {
        let current = existing.url().map_err(|error| error.to_string())?;
        if current.origin() == url.origin() {
            existing.navigate(url).map_err(|error| error.to_string())?;
            return existing.set_focus().map_err(|error| error.to_string());
        }
        existing.destroy().map_err(|error| error.to_string())?;
    }
    let allowed_origin = url.origin();
    WebviewWindowBuilder::new(&app, "workspace", WebviewUrl::External(url))
        .title("VoiceFlow AI Studio")
        .inner_size(1100.0, 760.0)
        .on_navigation(move |target| target.origin() == allowed_origin)
        .build()
        .map(|_| ())
        .map_err(|error| error.to_string())
}

fn main() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![open_workspace])
        .run(tauri::generate_context!())
        .expect("Could not start VoiceFlow AI");
}
