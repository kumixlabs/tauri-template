mod snap_layout;
mod window_state;

use tauri::Manager;

#[tauri::command]
fn greet(name: &str) -> String {
    let trimmed = name.trim();
    if trimmed.is_empty() {
        "Hello from Kumix Tauri!".to_string()
    } else {
        format!("Hello, {trimmed}! Welcome to Kumix Tauri.")
    }
}

/// Returns whether this build supports in-app updates (disabled in debug, non-AppImage Linux, or `.portable` Windows builds).
#[tauri::command]
fn supports_in_app_updates() -> bool {
    if cfg!(debug_assertions) {
        return false;
    }
    #[cfg(target_os = "linux")]
    {
        if std::env::var_os("APPIMAGE").is_none() {
            return false;
        }
    }
    #[cfg(windows)]
    {
        if std::env::current_exe()
            .ok()
            .and_then(|exe| {
                exe.parent()
                    .map(|dir| dir.join(concat!(env!("CARGO_PKG_NAME"), ".portable")))
            })
            .is_some_and(|marker| marker.is_file())
        {
            return false;
        }
    }
    true
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        // Single instance: a second launch focuses the running window
        // instead of spawning a duplicate.
        .plugin(tauri_plugin_single_instance::init(|app, _argv, _cwd| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.unminimize();
                let _ = window.show();
                let _ = window.set_focus();
            }
        }))
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .manage(snap_layout::SnapLayoutState::default())
        .manage(window_state::WindowStateManager::default())
        .setup(|app| {
            if let Some(window) = app.get_webview_window("main") {
                window_state::restore_window_state(&window);

                let win_clone = window.clone();
                window.on_window_event(move |event| match event {
                    tauri::WindowEvent::Resized(_) | tauri::WindowEvent::Moved(_) => {
                        window_state::update_window_geometry(&win_clone, false);
                    }
                    tauri::WindowEvent::CloseRequested { .. } | tauri::WindowEvent::Destroyed => {
                        window_state::update_window_geometry(&win_clone, true);
                    }
                    _ => {}
                });
            }

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            greet,
            supports_in_app_updates,
            snap_layout::set_maximize_button_rect,
            window_state::reset_window_state,
        ])
        .build(tauri::generate_context!())
        .expect("error while building Tauri application")
        .run(|app, event| {
            if let tauri::RunEvent::Exit = event {
                if let Some(window) = app.get_webview_window("main") {
                    window_state::update_window_geometry(&window, true);
                }
            }
        });
}

#[cfg(test)]
mod tests {
    use super::greet;

    #[test]
    fn test_greet_with_name() {
        assert_eq!(greet("Kumix"), "Hello, Kumix! Welcome to Kumix Tauri.");
    }

    #[test]
    fn test_greet_empty() {
        assert_eq!(greet("   "), "Hello from Kumix Tauri!");
    }
}
