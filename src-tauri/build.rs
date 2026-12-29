fn main() {
    #[cfg(target_os = "macos")]
    build_translator();
    // Use a custom Windows application manifest that opts the process into long
    // path support (#298/#299). app_manifest() replaces Tauri's default, so the
    // manifest file re-declares the Common-Controls v6 dependency Tauri ships.
    // On non-Windows targets the manifest is simply ignored.
    tauri_build::try_build(
        tauri_build::Attributes::new().windows_attributes(
            tauri_build::WindowsAttributes::new()
                .app_manifest(include_str!("windows-app-manifest.xml")),
        ),
    )
    .expect("failed to run tauri-build");
}

#[cfg(target_os = "macos")]
fn build_translator() {
    use std::{env, fs, process::Command};
    if env::var("CARGO_CFG_TARGET_OS").unwrap() != "macos" {
        return;
    }
    println!("cargo:rerun-if-changed=Translate.swift");
    let triple = env::var("TARGET").unwrap();
    let arch = match env::var("CARGO_CFG_TARGET_ARCH").unwrap().as_str() {
        "aarch64" => "arm64",
        "x86_64" => "x86_64",
        _ => panic!("unsupported Mac architecture"),
    };
    fs::create_dir_all("target").unwrap();
    let status = Command::new("xcrun")
        .args(["swiftc", "-parse-as-library", "-target"])
        .arg(format!("{arch}-apple-macos12.0"))
        .args(["Translate.swift", "-o"])
        .arg(format!("target/skill-translate-{triple}"))
        .status()
        .expect("Swift compiler required for local translation");
    assert!(status.success(), "Build with Xcode 26 or later");
}
