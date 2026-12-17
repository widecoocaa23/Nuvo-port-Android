use std::time::Instant;

use axum::extract::{MatchedPath, Request, State};
use axum::http::header::AUTHORIZATION;
#[cfg(target_os = "android")]
use axum::http::header::HeaderValue;
use axum::http::{Method, StatusCode};
use axum::middleware::Next;
use axum::response::{IntoResponse, Response};

use crate::error::ApiError;
use crate::state::AppState;

/// Desktop requests use a bearer token. Android nests all routes under its app-private token path.
pub async fn require_token(State(state): State<AppState>, req: Request, next: Next) -> Response {
    #[cfg(target_os = "android")]
    // The Android router matches the unguessable token prefix before this middleware is reached.
    let android_request = true;
    #[cfg(not(target_os = "android"))]
    let android_request = false;
    #[cfg(target_os = "android")]
    let android_origin = req
        .headers()
        .get("origin")
        .is_some_and(|origin| origin == "https://localhost");
    #[cfg(not(target_os = "android"))]
    let android_origin = false;

    let presented = req
        .headers()
        .get(AUTHORIZATION)
        .and_then(|v| v.to_str().ok())
        .and_then(|v| v.strip_prefix("Bearer "));
    if !android_request
        && !presented
            .is_some_and(|token| constant_time_eq(token.as_bytes(), state.token.as_bytes()))
    {
        return ApiError::Unauthorized.into_response();
    }
    let method = req.method().clone();
    // The route template, never the raw path: track ids in URLs would leave a listening history in the log.
    let path = req
        .extensions()
        .get::<MatchedPath>()
        .map_or("<unmatched>", MatchedPath::as_str)
        .to_string();
    let started = Instant::now();
    let response = if android_origin && method == Method::OPTIONS {
        StatusCode::NO_CONTENT.into_response()
    } else {
        next.run(req).await
    };
    #[cfg(target_os = "android")]
    let mut response = response;
    #[cfg(target_os = "android")]
    if android_origin {
        let headers = response.headers_mut();
        headers.insert(
            "access-control-allow-origin",
            HeaderValue::from_static("https://localhost"),
        );
        headers.insert(
            "access-control-allow-methods",
            HeaderValue::from_static("GET, POST, PUT, PATCH, DELETE, OPTIONS, HEAD"),
        );
        headers.insert(
            "access-control-allow-headers",
            HeaderValue::from_static("authorization, content-type, range"),
        );
        headers.insert(
            "access-control-expose-headers",
            HeaderValue::from_static("*"),
        );
        headers.insert("vary", HeaderValue::from_static("Origin"));
    }
    tracing::info!(%method, %path, status = response.status().as_u16(), ms = started.elapsed().as_millis() as u64, "request");
    response
}

fn constant_time_eq(a: &[u8], b: &[u8]) -> bool {
    a.len() == b.len() && a.iter().zip(b).fold(0u8, |acc, (x, y)| acc | (x ^ y)) == 0
}
