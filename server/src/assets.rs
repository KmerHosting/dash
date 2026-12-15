//! The interface files: embedded at build time (build.rs) or read from a folder at start-up.

use std::borrow::Cow;
use std::collections::HashMap;
use std::io::{Read, Write};
use std::path::Path;

mod embedded {
    include!(concat!(env!("OUT_DIR"), "/assets.rs"));
}

/// One file of the interface.
#[derive(Debug, Clone)]
pub struct Asset {
    pub mime: &'static str,
    /// `true` when `bytes` is gzip-compressed (text files).
    pub gzipped: bool,
    pub bytes: Cow<'static, [u8]>,
}

impl Asset {
    /// The file's own bytes (decompressed when stored gzipped).
    pub fn plain(&self) -> Cow<'_, [u8]> {
        if !self.gzipped {
            return Cow::Borrowed(&self.bytes);
        }
        let mut out = Vec::new();
        match flate2::read::GzDecoder::new(&self.bytes[..]).read_to_end(&mut out) {
            Ok(_) => Cow::Owned(out),
            Err(_) => Cow::Owned(Vec::new()),
        }
    }
}

/// Every file of the interface, by URL path (`/assets/index-abc.js`).
#[derive(Debug, Clone, Default)]
pub struct AssetStore {
    files: HashMap<String, Asset>,
}

impl AssetStore {
    /// The interface built into this binary.
    pub fn embedded() -> Self {
        let files = embedded::ASSETS
            .iter()
            .map(|(url, mime, gzipped, bytes)| {
                (
                    url.to_string(),
                    Asset {
                        mime,
                        gzipped: *gzipped,
                        bytes: Cow::Borrowed(bytes),
                    },
                )
            })
            .collect();
        AssetStore { files }
    }

    /// The files of a `web/dist` folder, read once now. Text files are gzipped like the embedded build.
    pub fn from_dir(dir: &Path) -> Result<Self, String> {
        if !dir.is_dir() {
            return Err(format!("DASH_WEB_DIR {} is not a folder", dir.display()));
        }
        let mut store = AssetStore::default();
        let mut stack = vec![dir.to_path_buf()];
        while let Some(current) = stack.pop() {
            let entries = std::fs::read_dir(&current).map_err(|e| format!("cannot read {}: {e}", current.display()))?;
            for entry in entries.flatten() {
                let path = entry.path();
                if path.is_dir() {
                    stack.push(path);
                    continue;
                }
                let Ok(rel) = path.strip_prefix(dir) else { continue };
                let url = format!("/{}", rel.to_string_lossy().replace('\\', "/"));
                let bytes = std::fs::read(&path).map_err(|e| format!("cannot read {}: {e}", path.display()))?;
                store.insert(&url, bytes);
            }
        }
        Ok(store)
    }

    /// Adds a file (tests, folder mode). Text types are stored gzipped.
    pub fn insert(&mut self, url: &str, bytes: Vec<u8>) {
        let mime = mime_for(url);
        let asset = if compressible(mime) {
            let mut encoder = flate2::write::GzEncoder::new(Vec::new(), flate2::Compression::default());
            let gz = encoder.write_all(&bytes).and_then(|_| encoder.finish());
            match gz {
                Ok(gz) => Asset {
                    mime,
                    gzipped: true,
                    bytes: Cow::Owned(gz),
                },
                Err(_) => Asset {
                    mime,
                    gzipped: false,
                    bytes: Cow::Owned(bytes),
                },
            }
        } else {
            Asset {
                mime,
                gzipped: false,
                bytes: Cow::Owned(bytes),
            }
        };
        self.files.insert(url.to_string(), asset);
    }

    pub fn get(&self, url: &str) -> Option<&Asset> {
        self.files.get(url)
    }

    pub fn has_index(&self) -> bool {
        self.files.contains_key("/index.html")
    }

    pub fn len(&self) -> usize {
        self.files.len()
    }

    pub fn is_empty(&self) -> bool {
        self.files.is_empty()
    }
}

/// Content type by extension (same table as build.rs).
pub fn mime_for(path: &str) -> &'static str {
    match path.rsplit('.').next().unwrap_or("").to_ascii_lowercase().as_str() {
        "html" => "text/html; charset=utf-8",
        "js" | "mjs" => "text/javascript; charset=utf-8",
        "css" => "text/css; charset=utf-8",
        "json" | "map" => "application/json",
        "webmanifest" => "application/manifest+json",
        "txt" => "text/plain; charset=utf-8",
        "xml" => "application/xml",
        "svg" => "image/svg+xml",
        "png" => "image/png",
        "jpg" | "jpeg" => "image/jpeg",
        "webp" => "image/webp",
        "gif" => "image/gif",
        "ico" => "image/x-icon",
        "woff2" => "font/woff2",
        "woff" => "font/woff",
        "ttf" => "font/ttf",
        "otf" => "font/otf",
        _ => "application/octet-stream",
    }
}

fn compressible(mime: &str) -> bool {
    mime.starts_with("text/")
        || mime.starts_with("application/json")
        || mime.starts_with("application/manifest+json")
        || mime.starts_with("application/xml")
        || mime == "image/svg+xml"
        || mime == "image/x-icon"
        || mime == "font/ttf"
        || mime == "font/otf"
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn text_is_stored_gzipped_and_read_back() {
        let mut store = AssetStore::default();
        store.insert("/index.html", b"<html></html>".to_vec());
        store.insert("/logo.png", vec![1, 2, 3]);
        let index = store.get("/index.html").unwrap();
        assert!(index.gzipped);
        assert_eq!(&*index.plain(), b"<html></html>");
        let logo = store.get("/logo.png").unwrap();
        assert!(!logo.gzipped);
        assert_eq!(logo.mime, "image/png");
        assert!(store.has_index());
        assert_eq!(store.len(), 2);
    }

    #[test]
    fn manifest_has_its_own_type() {
        assert_eq!(mime_for("/manifest.webmanifest"), "application/manifest+json");
        assert_eq!(mime_for("/auth/lxc-overview-960.webp"), "image/webp");
    }
}
