mod cache;
mod snap_layout;
mod window_state;

use std::sync::atomic::{AtomicBool, Ordering};
use tauri::Manager;

#[tauri::command]
fn greet(app: tauri::AppHandle, name: &str) -> String {
    greeting(&app.package_info().name, name)
}

fn greeting(product: &str, name: &str) -> String {
    let trimmed = name.trim();
    if trimmed.is_empty() {
        format!("Hello from {product}!")
    } else {
        format!("Hello, {trimmed}! Welcome to {product}.")
    }
}

#[cfg(any(windows, test))]
fn is_portable_windows_exe(exe: &std::path::Path, pkg_name: &str) -> bool {
    let has_marker = exe
        .parent()
        .map(|dir| dir.join(format!("{pkg_name}.portable")))
        .is_some_and(|marker| marker.is_file());
    let has_portable_suffix = exe
        .file_name()
        .and_then(|name| name.to_str())
        .is_some_and(|name| name.to_ascii_lowercase().ends_with("-portable.exe"));
    has_marker || has_portable_suffix
}

/// Returns whether this build supports in-app updates (disabled in debug, non-AppImage Linux, or `.portable` / `-portable.exe` Windows builds).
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
            .is_some_and(|exe| is_portable_windows_exe(&exe, env!("CARGO_PKG_NAME")))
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
                window_state::focus_window(&window);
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
        .on_page_load(|webview, payload| {
            static INITIAL_FOCUS: AtomicBool = AtomicBool::new(false);
            if matches!(payload.event(), tauri::webview::PageLoadEvent::Finished)
                && !INITIAL_FOCUS.swap(true, Ordering::SeqCst)
            {
                if let Some(window) = webview.app_handle().get_webview_window(webview.label()) {
                    window_state::focus_window(&window);
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            greet,
            cache::cache_size,
            cache::clear_cache,
            supports_in_app_updates,
            snap_layout::set_maximize_button_rect,
            window_state::reset_window_state,
        ])
        .build(tauri::generate_context!())
        .expect("error while building Tauri application")
        .run(|app, event| match event {
            tauri::RunEvent::Ready => {
                if let Some(window) = app.get_webview_window("main") {
                    window_state::focus_window(&window);
                }
            }
            tauri::RunEvent::Exit => {
                if let Some(window) = app.get_webview_window("main") {
                    window_state::update_window_geometry(&window, true);
                }
            }
            _ => {}
        });
}

#[cfg(test)]
mod tests {
    use super::{greeting, is_portable_windows_exe};
    use std::path::Path;

    #[test]
    fn test_greet_with_name() {
        assert_eq!(
            greeting("Kumix Tauri", "Kumix"),
            "Hello, Kumix! Welcome to Kumix Tauri."
        );
    }

    #[test]
    fn test_greet_empty() {
        assert_eq!(greeting("Kumix Tauri", "   "), "Hello from Kumix Tauri!");
    }

    #[test]
    fn test_portable_windows_exe_detection() {
        let pkg = env!("CARGO_PKG_NAME");
        let portable_exe = Path::new("C:/Downloads/App-0.1.4-windows-x64-portable.exe");
        assert!(is_portable_windows_exe(portable_exe, pkg));

        let temp_dir = std::env::temp_dir().join(format!("{pkg}-portable-{}", std::process::id()));
        std::fs::create_dir_all(&temp_dir).unwrap();
        let marker = temp_dir.join(format!("{pkg}.portable"));
        std::fs::write(&marker, "").unwrap();
        assert!(is_portable_windows_exe(&temp_dir.join("App.exe"), pkg));
        let _ = std::fs::remove_dir_all(&temp_dir);

        let installed_exe = Path::new("C:/Program Files/App/app.exe");
        assert!(!is_portable_windows_exe(installed_exe, pkg));
    }
}
