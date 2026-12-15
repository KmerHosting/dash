use kmerhosting_dash::{assets::AssetStore, config::Config, http};
use tracing_subscriber::EnvFilter;

#[tokio::main]
async fn main() {
    tracing_subscriber::fmt()
        .with_env_filter(EnvFilter::try_from_default_env().unwrap_or_else(|_| EnvFilter::new("info")))
        .with_ansi(std::io::IsTerminal::is_terminal(&std::io::stdout()))
        .init();

    let config = match Config::from_env() {
        Ok(config) => config,
        Err(message) => {
            eprintln!("kmerhosting-dash: {message}");
            std::process::exit(2);
        }
    };
    let store = match &config.web_dir {
        Some(dir) => match AssetStore::from_dir(dir) {
            Ok(store) => store,
            Err(message) => {
                eprintln!("kmerhosting-dash: {message}");
                std::process::exit(2);
            }
        },
        None => AssetStore::embedded(),
    };
    if !store.has_index() {
        tracing::warn!("the interface is not built: run `cd web && bun run build` and rebuild the server");
    }

    let listener = match tokio::net::TcpListener::bind(config.addr).await {
        Ok(listener) => listener,
        Err(error) => {
            eprintln!("kmerhosting-dash: cannot listen on {}: {error}", config.addr);
            std::process::exit(1);
        }
    };
    tracing::info!(
        addr = %config.addr,
        version = kmerhosting_dash::VERSION,
        commit = kmerhosting_dash::COMMIT,
        files = store.len(),
        "KmerHosting Dashboard is listening"
    );
    let app = http::router(http::AppState::new(store));
    if let Err(error) = axum::serve(listener, app).with_graceful_shutdown(shutdown()).await {
        eprintln!("kmerhosting-dash: {error}");
        std::process::exit(1);
    }
}

async fn shutdown() {
    let ctrl_c = async {
        let _ = tokio::signal::ctrl_c().await;
    };
    #[cfg(unix)]
    let terminate = async {
        match tokio::signal::unix::signal(tokio::signal::unix::SignalKind::terminate()) {
            Ok(mut signal) => {
                signal.recv().await;
            }
            Err(_) => std::future::pending::<()>().await,
        }
    };
    #[cfg(not(unix))]
    let terminate = std::future::pending::<()>();
    tokio::select! {
        _ = ctrl_c => {},
        _ = terminate => {},
    }
    tracing::info!("shutting down");
}
