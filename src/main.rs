mod app;
mod model;
mod parse;
mod stopwatch;
mod store;

use app::App;
use axum::extract::{Path, State};
use axum::http::{header, StatusCode, Uri};
use axum::response::sse::{Event, KeepAlive, Sse};
use axum::response::{IntoResponse, Response};
use axum::routing::{get, post};
use axum::{Json, Router};
use clap::Parser;
use futures::Stream;
use rust_embed::Embed;
use serde::Deserialize;
use std::convert::Infallible;
use std::net::SocketAddr;
use std::path::PathBuf;
use std::sync::Arc;
use std::time::Duration;
use store::Store;
use tokio_stream::wrappers::WatchStream;
use tokio_stream::StreamExt;

#[derive(Parser)]
#[command(name = "ttckr-web", about = "Serve the ttckr web interface for a store directory")]
struct Cli {
    #[arg(default_value = "store", help = "Store directory (see STORE.md)")]
    store: PathBuf,
    #[arg(long, default_value = "127.0.0.1:7878")]
    addr: SocketAddr,
}

#[derive(Embed)]
#[folder = "frontend/dist"]
struct Assets;

struct ApiError(anyhow::Error);

impl From<anyhow::Error> for ApiError {
    fn from(e: anyhow::Error) -> Self {
        Self(e)
    }
}

impl IntoResponse for ApiError {
    fn into_response(self) -> Response {
        let body = Json(serde_json::json!({ "error": format!("{:#}", self.0) }));
        (StatusCode::BAD_REQUEST, body).into_response()
    }
}

type ApiResult = Result<StatusCode, ApiError>;

#[derive(Deserialize)]
struct CreateTask {
    name: String,
}

#[derive(Deserialize)]
struct AddEntry {
    from: String,
    to: String,
}

async fn state(State(app): State<Arc<App>>) -> impl IntoResponse {
    ([(header::CONTENT_TYPE, "application/json")], app.current().to_string())
}

async fn events(State(app): State<Arc<App>>) -> Sse<impl Stream<Item = Result<Event, Infallible>>> {
    let stream = WatchStream::new(app.subscribe()).map(|json| Ok(Event::default().data(json.as_str())));
    Sse::new(stream).keep_alive(KeepAlive::default())
}

async fn create_task(State(app): State<Arc<App>>, Json(body): Json<CreateTask>) -> ApiResult {
    app.create(&body.name)?;
    Ok(StatusCode::CREATED)
}

async fn add_entry(State(app): State<Arc<App>>, Path(task): Path<String>, Json(body): Json<AddEntry>) -> ApiResult {
    app.add(&task, &body.from, &body.to)?;
    Ok(StatusCode::CREATED)
}

async fn start_stopwatch(State(app): State<Arc<App>>, Path(task): Path<String>) -> ApiResult {
    app.start(&task)?;
    Ok(StatusCode::NO_CONTENT)
}

async fn stop_stopwatch(State(app): State<Arc<App>>, Path(task): Path<String>) -> ApiResult {
    app.stop(&task)?;
    Ok(StatusCode::NO_CONTENT)
}

async fn asset(uri: Uri) -> Response {
    let path = uri.path().trim_start_matches('/');
    let (path, file) = match Assets::get(path) {
        Some(file) => (path, file),
        None => match Assets::get("index.html") {
            Some(file) => ("index.html", file),
            None => return (StatusCode::NOT_FOUND, "frontend not built").into_response(),
        },
    };
    let mime = mime_guess::from_path(path).first_or_octet_stream();
    ([(header::CONTENT_TYPE, mime.as_ref().to_string())], file.data).into_response()
}

#[tokio::main]
async fn main() -> anyhow::Result<()> {
    let cli = Cli::parse();
    if cli.store.exists() && !cli.store.is_dir() {
        anyhow::bail!("store '{}' is not a directory", cli.store.display());
    }
    println!("store: {}", cli.store.display());
    let app = App::new(Store::new(cli.store));

    let ticker = app.clone();
    tokio::spawn(async move {
        let mut interval = tokio::time::interval(Duration::from_millis(500));
        loop {
            interval.tick().await;
            let app = ticker.clone();
            let _ = tokio::task::spawn_blocking(move || app.tick()).await;
        }
    });

    let router = Router::new()
        .route("/api/state", get(state))
        .route("/api/events", get(events))
        .route("/api/tasks", post(create_task))
        .route("/api/tasks/:task/entries", post(add_entry))
        .route("/api/tasks/:task/stopwatch", post(start_stopwatch).delete(stop_stopwatch))
        .fallback(asset)
        .with_state(app.clone());

    let listener = tokio::net::TcpListener::bind(cli.addr).await?;
    println!("ttckr-web listening on http://{}", cli.addr);
    axum::serve(listener, router)
        .with_graceful_shutdown(async {
            let _ = tokio::signal::ctrl_c().await;
        })
        .await?;

    tokio::task::spawn_blocking(move || app.stop_all()).await?;
    Ok(())
}
