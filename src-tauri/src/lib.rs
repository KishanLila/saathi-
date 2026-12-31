use tauri::{
    menu::{Menu, MenuItem},
    tray::TrayIconBuilder,
    AppHandle, Manager, WebviewUrl, WebviewWindowBuilder,
};
use tauri_plugin_autostart::MacosLauncher;
use tauri_plugin_global_shortcut::{Code, GlobalShortcutExt, Modifiers, Shortcut, ShortcutState};
use tauri_plugin_notification::NotificationExt;

#[tauri::command]
fn set_autostart(app: AppHandle, enabled: bool) -> Result<(), String> {
    use tauri_plugin_autostart::ManagerExt;
    let manager = app.autolaunch();
    if enabled {
        manager.enable().map_err(|e| e.to_string())
    } else {
        manager.disable().map_err(|e| e.to_string())
    }
}

#[tauri::command]
fn notify(app: AppHandle, title: String, body: String) -> Result<(), String> {
    app.notification()
        .builder()
        .title(title)
        .body(body)
        .show()
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn open_main(app: AppHandle, hash: String) -> Result<(), String> {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.show();
        let _ = window.set_focus();
        let safe = hash.replace('\\', "").replace('\'', "").replace('"', "");
        let _ = window.eval(&format!(
            "location.hash = '{safe}'; window.dispatchEvent(new Event('saathi-draft'));"
        ));
    }
    Ok(())
}

#[tauri::command]
fn set_click_through(app: AppHandle, ignore: bool) -> Result<(), String> {
    if let Some(window) = app.get_webview_window("overlay") {
        window.set_ignore_cursor_events(ignore).map_err(|e| e.to_string())?;
        if !ignore {
            let _ = window.set_focus();
        }
    }
    Ok(())
}

fn open_point_chat(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("point") {
        let _ = window.show();
        let _ = window.set_focus();
        return;
    }
    let _ = WebviewWindowBuilder::new(app, "point", WebviewUrl::App("index.html#/point-chat".into()))
        .title("Point and Chat")
        .inner_size(440.0, 640.0)
        .always_on_top(true)
        .decorations(true)
        .build();
}

#[tauri::command]
fn save_session(value: String) -> Result<(), String> {
    keyring::Entry::new("saathi", "session")
        .and_then(|entry| entry.set_password(&value))
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn load_session() -> Result<String, String> {
    match keyring::Entry::new("saathi", "session").and_then(|entry| entry.get_password()) {
        Ok(value) => Ok(value),
        Err(keyring::Error::NoEntry) => Ok(String::new()),
        Err(error) => Err(error.to_string()),
    }
}

#[tauri::command]
fn clear_session() -> Result<(), String> {
    match keyring::Entry::new("saathi", "session").and_then(|entry| entry.delete_credential()) {
        Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
        Err(error) => Err(error.to_string()),
    }
}

fn show_main(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.show();
        let _ = window.set_focus();
        let _ = window.eval("location.hash = '#/chat'");
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_autostart::init(
            MacosLauncher::LaunchAgent,
            Some(vec!["--hidden"]),
        ))
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .invoke_handler(tauri::generate_handler![set_autostart, notify, set_click_through, open_main, save_session, load_session, clear_session])
        .setup(|app| {
            let show = MenuItem::with_id(app, "show", "Open Saathi", true, None::<&str>)?;
            let roam = MenuItem::with_id(app, "roam", "Show or hide roaming character", true, None::<&str>)?;
            let quit = MenuItem::with_id(app, "quit", "Quit", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&show, &roam, &quit])?;
            let _tray = TrayIconBuilder::new()
                .menu(&menu)
                .tooltip("Saathi")
                .on_menu_event(|app, event| match event.id.as_ref() {
                    "show" => show_main(app),
                    "roam" => {
                        if let Some(window) = app.get_webview_window("overlay") {
                            let _ = window.eval("window.dispatchEvent(new Event('saathi-toggle-roam'))");
                        }
                        if let Some(window) = app.get_webview_window("main") {
                            let _ = window.eval("window.dispatchEvent(new Event('saathi-toggle-roam'))");
                        }
                    }
                    "quit" => app.exit(0),
                    _ => {}
                })
                .build(app)?;

            let overlay = WebviewWindowBuilder::new(app, "overlay", WebviewUrl::App("index.html#/desktop-overlay".into()))
                .title("Saathi helpers")
                .transparent(true)
                .decorations(false)
                .always_on_top(true)
                .skip_taskbar(true)
                .fullscreen(true)
                .visible(true)
                .build()?;
            overlay.set_ignore_cursor_events(true)?;

            let shortcut = Shortcut::new(Some(Modifiers::CONTROL | Modifiers::SHIFT), Code::Space);
            app.global_shortcut().on_shortcut(shortcut, |app, _shortcut, event| {
                if event.state == ShortcutState::Pressed {
                    show_main(app);
                }
            })?;
            let point = Shortcut::new(Some(Modifiers::ALT), Code::Space);
            app.global_shortcut().on_shortcut(point, |app, _shortcut, event| {
                if event.state == ShortcutState::Pressed {
                    open_point_chat(app);
                }
            })?;
            let point_win = Shortcut::new(Some(Modifiers::CONTROL | Modifiers::ALT), Code::Space);
            app.global_shortcut().on_shortcut(point_win, |app, _shortcut, event| {
                if event.state == ShortcutState::Pressed {
                    open_point_chat(app);
                }
            })?;
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running Saathi");
}
