#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use tauri::{Url, WebviewUrl, WebviewWindowBuilder};

fn local(url: &Url) -> bool {
    url.scheme() == "http" && url.host_str() == Some("localhost") && url.port() == Some(4391)
}

fn main() {
    tauri::Builder::default()
        .setup(|app| {
            WebviewWindowBuilder::new(
                app,
                "main",
                WebviewUrl::External("http://localhost:4391/chat".parse()?),
            )
            .title("Relay")
            .inner_size(1280.0, 850.0)
            .min_inner_size(400.0, 520.0)
            .on_navigation(local)
            .build()?;
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("Unable to start Relay");
}

#[test]
fn restrict_navigation_to_relay() {
    assert!(local(&Url::parse("http://localhost:4391/chat").unwrap()));
    for url in [
        "http://localhost:8000/mcp",
        "http://localhost.example:4391",
        "http://localhost:4391@example.com",
        "file:///tmp/chat",
    ] {
        assert!(!local(&Url::parse(url).unwrap()));
    }
}
