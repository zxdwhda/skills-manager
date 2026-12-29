#[tauri::command]
pub async fn translate_skill(texts: Vec<String>) -> Result<Vec<Option<String>>, &'static str> {
    #[cfg(not(target_os = "macos"))]
    {
        let _ = texts;
        Err("unsupported")
    }
    #[cfg(target_os = "macos")]
    {
        use std::{process::Stdio, time::Duration};
        use tokio::{io::AsyncWriteExt, process::Command, time::timeout};

        if texts.is_empty() || texts.len() > 16 || texts.iter().any(|s| s.len() > 8192) {
            return Err("invalid");
        }
        let binary = std::env::current_exe()
            .map_err(|_| "unsupported")?
            .with_file_name("skill-translate");
        let input = serde_json::to_vec(&texts).map_err(|_| "invalid")?;
        timeout(Duration::from_secs(60), async {
            let mut child = Command::new(binary)
                .kill_on_drop(true)
                .stdin(Stdio::piped())
                .stdout(Stdio::piped())
                .stderr(Stdio::null())
                .spawn()
                .map_err(|_| "unsupported")?;
            let mut stdin = child.stdin.take().ok_or("failed")?;
            // A missing language pack can close the pipe early. Read the exit status.
            let written = stdin.write_all(&input).await;
            drop(stdin);
            let output = child.wait_with_output().await.map_err(|_| "failed")?;
            match output.status.code() {
                Some(2) => Err("missing"),
                Some(3) | None => Err("unsupported"),
                Some(0) if written.is_ok() => {
                    serde_json::from_slice(&output.stdout).map_err(|_| "failed")
                }
                _ => Err("failed"),
            }
        })
        .await
        .map_err(|_| "failed")?
    }
}
