//! Settings, read from the environment once at start-up.

use std::net::SocketAddr;
use std::path::PathBuf;

/// Address the server listens on when `DASH_ADDR` is not set. nginx (deploy/) proxies
/// dash.kmerhosting.com to it and keeps TLS.
pub const DEFAULT_ADDR: &str = "127.0.0.1:8095";

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Config {
    /// `DASH_ADDR`: where to listen.
    pub addr: SocketAddr,
    /// `DASH_WEB_DIR`: serve this folder (a `web/dist` build) instead of the embedded interface.
    pub web_dir: Option<PathBuf>,
}

impl Config {
    pub fn from_env() -> Result<Self, String> {
        Self::from_lookup(|name| std::env::var(name).ok())
    }

    /// Same as [`Config::from_env`], reading variables through `lookup` (for tests).
    pub fn from_lookup(lookup: impl Fn(&str) -> Option<String>) -> Result<Self, String> {
        let addr_text = lookup("DASH_ADDR")
            .map(|value| value.trim().to_string())
            .filter(|value| !value.is_empty())
            .unwrap_or_else(|| DEFAULT_ADDR.to_string());
        let addr = addr_text
            .parse::<SocketAddr>()
            .map_err(|_| format!("DASH_ADDR must be an address and port such as {DEFAULT_ADDR}, not {addr_text:?}"))?;
        let web_dir = lookup("DASH_WEB_DIR")
            .map(|value| value.trim().to_string())
            .filter(|value| !value.is_empty())
            .map(PathBuf::from);
        Ok(Config { addr, web_dir })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn defaults_to_local_port() {
        let config = Config::from_lookup(|_| None).unwrap();
        assert_eq!(config.addr, DEFAULT_ADDR.parse().unwrap());
        assert_eq!(config.web_dir, None);
    }

    #[test]
    fn reads_address_and_folder() {
        let config = Config::from_lookup(|name| match name {
            "DASH_ADDR" => Some("0.0.0.0:9000".into()),
            "DASH_WEB_DIR" => Some("/srv/dash".into()),
            _ => None,
        })
        .unwrap();
        assert_eq!(config.addr, "0.0.0.0:9000".parse().unwrap());
        assert_eq!(config.web_dir, Some(PathBuf::from("/srv/dash")));
    }

    #[test]
    fn rejects_a_bad_address() {
        let error = Config::from_lookup(|name| (name == "DASH_ADDR").then(|| "localhost".into())).unwrap_err();
        assert!(error.contains("DASH_ADDR"));
    }
}
