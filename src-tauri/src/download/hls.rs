//! HLS (m3u8) support: resolve a master playlist to one variant, then download
//! every segment (plus keys and init sections) next to a rewritten local
//! playlist that any HLS player — hls.js in the app, VLC, mpv — can read offline.

use reqwest::Url;

#[derive(Debug, Clone, PartialEq)]
pub struct Variant {
    pub url: Url,
    pub bandwidth: u64,
    /// Picture height from RESOLUTION=WxH, when given.
    pub height: Option<u32>,
}

/// A media playlist, ready to be localised.
#[derive(Debug, Clone, PartialEq)]
pub struct MediaPlaylist {
    /// Original lines, URIs to be swapped for local names by `render_local`.
    lines: Vec<Line>,
    /// Every remote resource to fetch, in playlist order.
    pub resources: Vec<Resource>,
}

#[derive(Debug, Clone, PartialEq)]
enum Line {
    Verbatim(String),
    /// A segment URI line, index into `resources`.
    Segment(usize),
    /// A tag carrying `URI="..."` (EXT-X-KEY, EXT-X-MAP); the URI is swapped.
    TagWithUri { before: String, after: String, resource: usize },
}

#[derive(Debug, Clone, PartialEq)]
pub struct Resource {
    pub url: Url,
    /// File name inside the parts directory.
    pub local_name: String,
}

#[derive(Debug, PartialEq)]
pub enum Playlist {
    Master(Vec<Variant>),
    Media(MediaPlaylist),
}

#[derive(Debug, PartialEq)]
pub enum HlsError {
    NotAPlaylist,
    NoVariant,
    Live,
    Unsupported(&'static str),
    BadUrl(String),
}

impl std::fmt::Display for HlsError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            HlsError::NotAPlaylist => write!(f, "la réponse n'est pas une playlist HLS"),
            HlsError::NoVariant => write!(f, "playlist HLS sans flux lisible"),
            HlsError::Live => write!(f, "flux en direct : impossible à télécharger"),
            HlsError::Unsupported(what) => write!(f, "HLS non pris en charge : {what}"),
            HlsError::BadUrl(u) => write!(f, "URL invalide dans la playlist : {u}"),
        }
    }
}

impl std::error::Error for HlsError {}

fn resolve(base: &Url, uri: &str) -> Result<Url, HlsError> {
    base.join(uri.trim()).map_err(|_| HlsError::BadUrl(uri.to_string()))
}

/// Value of `NAME=` in an attribute list (`NAME=123` or `NAME="x"`).
fn attr<'a>(tag: &'a str, name: &str) -> Option<&'a str> {
    let list = tag.split_once(':')?.1;
    let mut rest = list;
    while !rest.is_empty() {
        let (key, after) = rest.split_once('=')?;
        let (value, next) = if let Some(quoted) = after.strip_prefix('"') {
            let end = quoted.find('"')?;
            (&quoted[..end], quoted[end + 1..].trim_start_matches(','))
        } else {
            match after.split_once(',') {
                Some((v, n)) => (v, n),
                None => (after, ""),
            }
        };
        if key.trim() == name {
            return Some(value);
        }
        rest = next;
    }
    None
}

/// Splits a tag around its `URI="..."` value.
fn split_uri(tag: &str) -> Option<(String, &str, String)> {
    let start = tag.find("URI=\"")? + 5;
    let len = tag[start..].find('"')?;
    Some((tag[..start].to_string(), &tag[start..start + len], tag[start + len..].to_string()))
}

pub fn parse(text: &str, base: &Url) -> Result<Playlist, HlsError> {
    let text = text.trim_start_matches('\u{feff}');
    if !text.trim_start().starts_with("#EXTM3U") {
        return Err(HlsError::NotAPlaylist);
    }

    if text.contains("#EXT-X-STREAM-INF") {
        let mut variants = Vec::new();
        let mut pending: Option<(u64, Option<u32>)> = None;
        for line in text.lines().map(str::trim) {
            if line.starts_with("#EXT-X-STREAM-INF") {
                let bandwidth = attr(line, "BANDWIDTH").and_then(|b| b.parse().ok()).unwrap_or(0);
                let height = attr(line, "RESOLUTION").and_then(|r| r.split_once('x')).and_then(|(_, h)| h.parse().ok());
                pending = Some((bandwidth, height));
            } else if !line.is_empty()
                && !line.starts_with('#')
                && let Some((bandwidth, height)) = pending.take()
            {
                variants.push(Variant { url: resolve(base, line)?, bandwidth, height });
            }
        }
        return if variants.is_empty() { Err(HlsError::NoVariant) } else { Ok(Playlist::Master(variants)) };
    }

    if !text.contains("#EXT-X-ENDLIST") {
        return Err(HlsError::Live);
    }
    if text.contains("#EXT-X-BYTERANGE") {
        return Err(HlsError::Unsupported("segments par plage d'octets (EXT-X-BYTERANGE)"));
    }

    let mut lines = Vec::new();
    let mut resources: Vec<Resource> = Vec::new();
    let mut segments = 0usize;
    let mut extras = 0usize;
    for line in text.lines().map(str::trim) {
        if line.is_empty() {
            continue;
        }
        if line.starts_with("#EXT-X-KEY") || line.starts_with("#EXT-X-MAP") {
            let method_none = attr(line, "METHOD") == Some("NONE");
            match split_uri(line) {
                Some((before, uri, after)) if !method_none => {
                    if line.starts_with("#EXT-X-KEY") && attr(line, "METHOD") != Some("AES-128") {
                        return Err(HlsError::Unsupported("chiffrement autre qu'AES-128 (DRM)"));
                    }
                    let url = resolve(base, uri)?;
                    // Same key/init repeated: reuse the first copy.
                    let resource = match resources.iter().position(|r| r.url == url) {
                        Some(i) => i,
                        None => {
                            extras += 1;
                            let ext = if line.starts_with("#EXT-X-KEY") { "key".to_string() } else { ext_of(&url, "mp4") };
                            resources.push(Resource { url, local_name: format!("extra_{extras:03}.{ext}") });
                            resources.len() - 1
                        }
                    };
                    lines.push(Line::TagWithUri { before, after, resource });
                }
                _ => lines.push(Line::Verbatim(line.to_string())),
            }
        } else if line.starts_with('#') {
            lines.push(Line::Verbatim(line.to_string()));
        } else {
            segments += 1;
            let url = resolve(base, line)?;
            let ext = ext_of(&url, "ts");
            resources.push(Resource { url, local_name: format!("seg_{segments:05}.{ext}") });
            lines.push(Line::Segment(resources.len() - 1));
        }
    }
    if segments == 0 {
        return Err(HlsError::NoVariant);
    }
    Ok(Playlist::Media(MediaPlaylist { lines, resources }))
}

/// Short, safe extension taken from the URL path, or `fallback`.
fn ext_of(url: &Url, fallback: &str) -> String {
    url.path()
        .rsplit('/')
        .next()
        .and_then(|name| name.rsplit_once('.'))
        .map(|(_, ext)| ext)
        .filter(|ext| (1..=4).contains(&ext.len()) && ext.chars().all(|c| c.is_ascii_alphanumeric()))
        .unwrap_or(fallback)
        .to_string()
}

/// Highest bandwidth wins: offline copies are made once, watched later.
pub fn best_variant(variants: &[Variant]) -> Option<&Variant> {
    variants.iter().max_by_key(|v| v.bandwidth)
}

/// The variant to download for a maximum picture height: the best one that
/// fits, else the smallest (never bigger than asked when it can be avoided).
/// No limit, or no RESOLUTION in the playlist: the best variant.
pub fn pick_variant(variants: &[Variant], max_height: Option<u32>) -> Option<&Variant> {
    let Some(max) = max_height else { return best_variant(variants) };
    if variants.iter().all(|v| v.height.is_none()) {
        return best_variant(variants);
    }
    let rank = |v: &&Variant| (v.height.unwrap_or(0), v.bandwidth);
    variants
        .iter()
        .filter(|v| v.height.is_some_and(|h| h <= max))
        .max_by_key(rank)
        .or_else(|| variants.iter().filter(|v| v.height.is_some()).min_by_key(rank))
}

impl MediaPlaylist {
    /// The playlist with every URI replaced by `<parts_dir>/<local name>`.
    pub fn render_local(&self, parts_dir: &str) -> String {
        let local = |i: usize| format!("{parts_dir}/{}", self.resources[i].local_name);
        let mut out = String::new();
        for line in &self.lines {
            match line {
                Line::Verbatim(s) => out.push_str(s),
                Line::Segment(i) => out.push_str(&local(*i)),
                Line::TagWithUri { before, after, resource } => {
                    out.push_str(before);
                    out.push_str(&local(*resource));
                    out.push_str(after);
                }
            }
            out.push('\n');
        }
        out
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn base() -> Url {
        Url::parse("https://cdn.example/path/master.m3u8?token=abc").unwrap()
    }

    #[test]
    fn master_playlist_lists_variants_with_resolved_urls() {
        let text = "#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=800000,RESOLUTION=640x360\nlow/index.m3u8\n#EXT-X-STREAM-INF:RESOLUTION=1920x1080,BANDWIDTH=5000000,CODECS=\"avc1.640028,mp4a.40.2\"\nhttps://other.example/hi.m3u8\n";
        let Playlist::Master(v) = parse(text, &base()).unwrap() else { panic!("expected master") };
        assert_eq!(v.len(), 2);
        assert_eq!(v[0].url.as_str(), "https://cdn.example/path/low/index.m3u8");
        assert_eq!(best_variant(&v).unwrap().url.as_str(), "https://other.example/hi.m3u8");
        assert_eq!(best_variant(&v).unwrap().bandwidth, 5_000_000);
    }

    fn variant(height: Option<u32>, bandwidth: u64) -> Variant {
        Variant { url: base(), bandwidth, height }
    }

    #[test]
    fn picks_the_best_variant_within_the_height_limit() {
        let v = [variant(Some(480), 900), variant(Some(1080), 5000), variant(Some(720), 2500), variant(Some(720), 2800)];
        assert_eq!(pick_variant(&v, Some(720)).unwrap().bandwidth, 2800);
        assert_eq!(pick_variant(&v, Some(1000)).unwrap().height, Some(720));
        assert_eq!(pick_variant(&v, Some(2160)).unwrap().height, Some(1080));
        assert_eq!(pick_variant(&v, None).unwrap().height, Some(1080));
        // nothing small enough: the smallest rather than the biggest
        assert_eq!(pick_variant(&v, Some(360)).unwrap().height, Some(480));
        // no RESOLUTION at all: best bandwidth
        assert_eq!(pick_variant(&[variant(None, 1), variant(None, 9)], Some(480)).unwrap().bandwidth, 9);
    }

    #[test]
    fn master_playlist_reads_resolutions() {
        let text = "#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=800000,RESOLUTION=854x480\nlow.m3u8\n#EXT-X-STREAM-INF:BANDWIDTH=900\nnores.m3u8\n";
        let Playlist::Master(v) = parse(text, &base()).unwrap() else { panic!() };
        assert_eq!(v[0].height, Some(480));
        assert_eq!(v[1].height, None);
    }

    #[test]
    fn media_playlist_is_rewritten_to_local_files() {
        let text = "#EXTM3U\n#EXT-X-VERSION:3\n#EXT-X-TARGETDURATION:10\n#EXT-X-KEY:METHOD=AES-128,URI=\"key.bin\",IV=0x1234\n#EXTINF:10.0,\nseg-1.ts?sig=1\n#EXTINF:10.0,\n/abs/seg-2.ts\n#EXT-X-ENDLIST\n";
        let Playlist::Media(m) = parse(text, &base()).unwrap() else { panic!("expected media") };
        let urls: Vec<_> = m.resources.iter().map(|r| r.url.as_str()).collect();
        assert_eq!(urls, ["https://cdn.example/path/key.bin", "https://cdn.example/path/seg-1.ts?sig=1", "https://cdn.example/abs/seg-2.ts"]);
        let local = m.render_local("Show.parts");
        assert!(local.contains("#EXT-X-KEY:METHOD=AES-128,URI=\"Show.parts/extra_001.key\",IV=0x1234\n"), "{local}");
        assert!(local.contains("#EXTINF:10.0,\nShow.parts/seg_00001.ts\n"));
        assert!(local.contains("Show.parts/seg_00002.ts\n#EXT-X-ENDLIST"));
        assert!(!local.contains("cdn.example"));
    }

    #[test]
    fn fmp4_init_section_and_repeated_key_are_fetched_once() {
        let text = "#EXTM3U\n#EXT-X-MAP:URI=\"init.mp4\"\n#EXT-X-KEY:METHOD=AES-128,URI=\"k\"\n#EXTINF:4,\na.m4s\n#EXT-X-KEY:METHOD=AES-128,URI=\"k\"\n#EXTINF:4,\nb.m4s\n#EXT-X-ENDLIST\n";
        let Playlist::Media(m) = parse(text, &base()).unwrap() else { panic!() };
        let names: Vec<_> = m.resources.iter().map(|r| r.local_name.as_str()).collect();
        assert_eq!(names, ["extra_001.mp4", "extra_002.key", "seg_00001.m4s", "seg_00002.m4s"]);
    }

    #[test]
    fn method_none_key_is_kept_verbatim() {
        let text = "#EXTM3U\n#EXT-X-KEY:METHOD=NONE\n#EXTINF:4,\na.ts\n#EXT-X-ENDLIST\n";
        let Playlist::Media(m) = parse(text, &base()).unwrap() else { panic!() };
        assert_eq!(m.resources.len(), 1);
        assert!(m.render_local("p").starts_with("#EXTM3U\n#EXT-X-KEY:METHOD=NONE\n"));
    }

    #[test]
    fn refuses_live_drm_byterange_and_non_playlists() {
        assert_eq!(parse("#EXTM3U\n#EXTINF:4,\na.ts\n", &base()), Err(HlsError::Live));
        assert!(matches!(
            parse("#EXTM3U\n#EXT-X-KEY:METHOD=SAMPLE-AES,URI=\"skd://x\"\n#EXTINF:4,\na.ts\n#EXT-X-ENDLIST\n", &base()),
            Err(HlsError::Unsupported(_))
        ));
        assert!(matches!(
            parse("#EXTM3U\n#EXT-X-BYTERANGE:100@0\n#EXTINF:4,\na.ts\n#EXT-X-ENDLIST\n", &base()),
            Err(HlsError::Unsupported(_))
        ));
        assert_eq!(parse("<html>", &base()), Err(HlsError::NotAPlaylist));
    }

    #[test]
    fn odd_extensions_fall_back_to_ts() {
        let text = "#EXTM3U\n#EXTINF:4,\nchunk?id=1\n#EXTINF:4,\nx.verylongext\n#EXT-X-ENDLIST\n";
        let Playlist::Media(m) = parse(text, &base()).unwrap() else { panic!() };
        assert_eq!(m.resources[0].local_name, "seg_00001.ts");
        assert_eq!(m.resources[1].local_name, "seg_00002.ts");
    }
}
