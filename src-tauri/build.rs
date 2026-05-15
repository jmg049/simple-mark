use std::path::PathBuf;
use std::process::Command;

fn main() {
    // `include_str!("../Welcome.md")` in lib.rs bakes the welcome doc into
    // the binary. Cargo's automatic dependency tracking for include_str!
    // is unreliable across some build modes, so tell it explicitly.
    println!("cargo:rerun-if-changed=Welcome.md");
    compile_scss();
    tauri_build::build();
}

fn compile_scss() {
    // styles_src/ lives at the repo root, one level above src-tauri/
    let manifest = PathBuf::from(env!("CARGO_MANIFEST_DIR"));
    let repo_root = manifest
        .parent()
        .expect("src-tauri must have a parent directory");
    let input = repo_root.join("styles_src/main.scss");
    let output = repo_root.join("src/styles.css");

    if !input.exists() {
        println!("cargo:warning=styles_src/main.scss missing — skipping SCSS build");
        return;
    }

    // Re-run when any SCSS source changes.
    println!("cargo:rerun-if-changed={}", input.display());
    let styles_dir = repo_root.join("styles_src");
    if let Ok(entries) = std::fs::read_dir(&styles_dir) {
        for e in entries.flatten() {
            println!("cargo:rerun-if-changed={}", e.path().display());
        }
    }

    let result = Command::new("grass").arg(&input).arg(&output).status();

    match result {
        Ok(s) if s.success() => {}
        Ok(s) => panic!("grass exited with status {}", s),
        Err(e) => {
            // grass not installed: skip if a vendored styles.css already exists,
            // otherwise fail loudly so the user knows.
            if output.exists() {
                println!(
                    "cargo:warning=grass CLI not found ({}). Using existing src/styles.css. \
                     Install it via: cargo install grass",
                    e
                );
            } else {
                panic!(
                    "grass CLI not found ({}) and no vendored src/styles.css. \
                     Install it via: cargo install grass",
                    e
                );
            }
        }
    }
}
