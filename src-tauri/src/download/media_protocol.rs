//! `movyx-media://` — serves completed downloads to the in-app player.
//!
//! URL: `movyx-media://localhost/<download id>/<path relative to the download's folder>`
//! (`http://movyx-media.localhost/...` on Windows/Android). Only the download's
//! own file and, for HLS, its `<stem>.parts/` folder are reachable.

use crate::download::manager::parts_dir_name;
use crate::download::{ConcreteDownloadState, DownloadFormat, DownloadId};
use std::path::{Component, Path, PathBuf};
use tauri::http::{header, Request, Response, StatusCode};
use tauri::{AppHandle, Manager, Runtime};
use tokio::io::{AsyncReadExt, AsyncSeekExt};

pub const SCHEME: &str = "movyx-media";
/// Upper bound of one ranged reply, so seeking never loads a whole film.
const MAX_CHUNK: u64 = 4 * 1024 * 1024;

fn percent_decode(s: &str) -> Option<String> {
    let bytes = s.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i] == b'%' {
            let hex = std::str::from_utf8(bytes.get(i + 1..i + 3)?).ok()?;
            out.push(u8::from_str_radix(hex, 16).ok()?);
            i += 3;
        } else {
            out.push(bytes[i]);
            i += 1;
        }
    }
    String::from_utf8(out).ok()
}

/// `/<id>/<rest>` → (id, decoded rest).
pub fn parse_path(path: &str) -> Option<(i64, String)> {
    let (id, rest) = path.trim_start_matches('/').split_once('/')?;
    Some((id.parse().ok()?, percent_decode(rest)?))
}

/// The file `rest` points to, if this download may serve it.
pub fn resolve(local_path: &Path, format: DownloadFormat, rest: &str) -> Option<PathBuf> {
    let rel = Path::new(rest);
    if rel.components().any(|c| !matches!(c, Component::Normal(_))) {
        return None; // no "..", no absolute path
    }
    let folder = local_path.parent()?;
    let candidate = folder.join(rel);
    if candidate == local_path {
        return Some(candidate);
    }
    if format == DownloadFormat::Hls && candidate.starts_with(folder.join(parts_dir_name(local_path))) {
        return Some(candidate);
    }
    None
}

/// `bytes=a-b` / `bytes=a-` / `bytes=-n` → inclusive (start, end), clamped to `len`.
pub fn parse_range(value: &str, len: u64) -> Option<(u64, u64)> {
    let spec = value.strip_prefix("bytes=")?.split(',').next()?.trim();
    let (a, b) = spec.split_once('-')?;
    let (start, end) = match (a.trim(), b.trim()) {
        ("", n) => {
            let n: u64 = n.parse().ok()?;
            (len.checked_sub(n.min(len))?, len.checked_sub(1)?)
        }
        (s, "") => (s.parse().ok()?, len.checked_sub(1)?),
        (s, e) => (s.parse().ok()?, e.parse::<u64>().ok()?.min(len.checked_sub(1)?)),
    };
    (start <= end && end < len).then_some((start, end))
}

fn mime(path: &Path) -> &'static str {
    match path.extension().and_then(|e| e.to_str()).unwrap_or("").to_ascii_lowercase().as_str() {
        "m3u8" => "application/vnd.apple.mpegurl",
        "ts" => "video/mp2t",
        "mp4" | "m4s" | "m4v" => "video/mp4",
        "mkv" => "video/x-matroska",
        "webm" => "video/webm",
        "aac" => "audio/aac",
        _ => "application/octet-stream",
    }
}

fn reply(status: StatusCode, body: Vec<u8>) -> Response<Vec<u8>> {
    Response::builder()
        .status(status)
        .header(header::ACCESS_CONTROL_ALLOW_ORIGIN, "*")
        .body(body)
        .unwrap()
}

pub async fn serve<R: Runtime>(app: AppHandle<R>, request: Request<Vec<u8>>) -> Response<Vec<u8>> {
    match try_serve(app, request).await {
        Ok(response) => response,
        Err(status) => reply(status, Vec::new()),
    }
}

async fn try_serve<R: Runtime>(app: AppHandle<R>, request: Request<Vec<u8>>) -> Result<Response<Vec<u8>>, StatusCode> {
    let (id, rest) = parse_path(request.uri().path()).ok_or(StatusCode::BAD_REQUEST)?;
    let state = app.try_state::<ConcreteDownloadState>().ok_or(StatusCode::SERVICE_UNAVAILABLE)?;
    let (local_path, format) = state
        .0
        .local_file(DownloadId::new(id))
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?
        .ok_or(StatusCode::NOT_FOUND)?;
    let path = resolve(&local_path, format, &rest).ok_or(StatusCode::FORBIDDEN)?;

    let mut file = tokio::fs::File::open(&path).await.map_err(|_| StatusCode::NOT_FOUND)?;
    let len = file.metadata().await.map_err(|_| StatusCode::NOT_FOUND)?.len();
    let range = request.headers().get(header::RANGE).and_then(|v| v.to_str().ok());

    let builder = Response::builder()
        .header(header::CONTENT_TYPE, mime(&path))
        .header(header::ACCEPT_RANGES, "bytes")
        .header(header::ACCESS_CONTROL_ALLOW_ORIGIN, "*");

    match range {
        Some(value) => {
            let (start, end) = match parse_range(value, len) {
                Some(r) => r,
                None => {
                    return Ok(Response::builder()
                        .status(StatusCode::RANGE_NOT_SATISFIABLE)
                        .header(header::CONTENT_RANGE, format!("bytes */{len}"))
                        .body(Vec::new())
                        .unwrap())
                }
            };
            let end = end.min(start + MAX_CHUNK - 1);
            let mut body = vec![0; (end - start + 1) as usize];
            file.seek(std::io::SeekFrom::Start(start)).await.map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
            file.read_exact(&mut body).await.map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
            Ok(builder
                .status(StatusCode::PARTIAL_CONTENT)
                .header(header::CONTENT_RANGE, format!("bytes {start}-{end}/{len}"))
                .body(body)
                .unwrap())
        }
        None => {
            let mut body = Vec::with_capacity(len as usize);
            file.read_to_end(&mut body).await.map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
            Ok(builder.status(StatusCode::OK).body(body).unwrap())
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_id_and_decodes_rest() {
        assert_eq!(parse_path("/12/Show%20S01E02.parts/seg_00001.ts"), Some((12, "Show S01E02.parts/seg_00001.ts".into())));
        assert_eq!(parse_path("/abc/x"), None);
        assert_eq!(parse_path("/12"), None);
    }

    #[test]
    fn only_the_download_and_its_parts_are_reachable() {
        let playlist = Path::new("/home/me/Videos/Show S01E02.m3u8");
        let hls = DownloadFormat::Hls;
        assert_eq!(resolve(playlist, hls, "Show S01E02.m3u8").as_deref(), Some(playlist));
        assert!(resolve(playlist, hls, "Show S01E02.parts/seg_00001.ts").is_some());
        assert!(resolve(playlist, hls, "Show S01E02.parts/../../.ssh/id_rsa").is_none());
        assert!(resolve(playlist, hls, "other.mp4").is_none());
        assert!(resolve(playlist, hls, "/etc/passwd").is_none());

        let mp4 = Path::new("/home/me/Videos/Film.mp4");
        assert!(resolve(mp4, DownloadFormat::File, "Film.mp4").is_some());
        assert!(resolve(mp4, DownloadFormat::File, "Film.parts/x.ts").is_none());
    }

    #[test]
    fn ranges() {
        assert_eq!(parse_range("bytes=0-", 1000), Some((0, 999)));
        assert_eq!(parse_range("bytes=100-199", 1000), Some((100, 199)));
        assert_eq!(parse_range("bytes=900-5000", 1000), Some((900, 999)));
        assert_eq!(parse_range("bytes=-100", 1000), Some((900, 999)));
        assert_eq!(parse_range("bytes=1000-", 1000), None);
        assert_eq!(parse_range("items=0-1", 1000), None);
        assert_eq!(parse_range("bytes=0-", 0), None);
    }
}
