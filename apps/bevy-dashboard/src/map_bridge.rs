//! Optional semantic link to the separately authorized loopback map session.
//! All network work happens on one bounded background thread. Browser events
//! remain view intents; the normal Ledger projection bridge supplies evidence.
use crate::codec;
use bevy::prelude::Resource;
use serde_json::{Value, json};
use std::{
    io::{Read, Write},
    net::{SocketAddr, TcpStream},
    sync::{
        Arc, Mutex,
        mpsc::{RecvTimeoutError, SyncSender, sync_channel},
    },
    time::{Duration, SystemTime, UNIX_EPOCH},
};

#[derive(Clone, PartialEq)]
pub struct LocalSelection {
    pub projection_id: String,
    pub selected_id: Option<String>,
}
#[derive(Resource)]
pub struct MapBridge {
    tx: Option<SyncSender<LocalSelection>>,
    latest: Arc<Mutex<Option<Result<Value, String>>>>,
}
fn exchange(path: &str, body: Option<&Value>, capability: &str) -> Result<Value, String> {
    let timeout = Duration::from_millis(800);
    let deadline = std::time::Instant::now() + timeout;
    let mut stream = TcpStream::connect_timeout(&SocketAddr::from(([127, 0, 0, 1], 8174)), timeout)
        .map_err(|_| "map_link_disconnected")?;
    stream
        .set_write_timeout(Some(timeout))
        .map_err(|_| "map_link_timeout")?;
    let raw = body
        .map(|b| serde_json::to_string(b).map_err(|_| "map_link_json"))
        .transpose()?
        .unwrap_or_default();
    let request = format!(
        "{} {} HTTP/1.0\r\nHost: 127.0.0.1:8174\r\nX-WLS-Native: {}\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{}",
        if body.is_some() { "POST" } else { "GET" },
        path,
        capability,
        raw.len(),
        raw
    );
    stream
        .write_all(request.as_bytes())
        .map_err(|_| "map_link_write")?;
    let mut raw = Vec::new();
    let mut chunk = [0u8; 8192];
    loop {
        let remaining = deadline
            .checked_duration_since(std::time::Instant::now())
            .ok_or("map_link_timeout")?;
        stream
            .set_read_timeout(Some(remaining))
            .map_err(|_| "map_link_timeout")?;
        let n = stream.read(&mut chunk).map_err(|_| "map_link_read")?;
        if n == 0 {
            break;
        }
        if raw.len() + n > 1_056_768 {
            return Err("map_link_size_limit".into());
        }
        raw.extend_from_slice(&chunk[..n]);
    }
    let split = raw
        .windows(4)
        .position(|w| w == b"\r\n\r\n")
        .ok_or("map_link_http")?;
    if split > 8192 {
        return Err("map_link_header_limit".into());
    }
    let header = std::str::from_utf8(&raw[..split]).map_err(|_| "map_link_http")?;
    if header.starts_with("HTTP/1.1 403 ")||header.starts_with("HTTP/1.0 403 "){return Err("map_link_access_revoked".into());}
    if !header.starts_with("HTTP/1.1 200 ")
        || header.to_ascii_lowercase().contains("transfer-encoding:")
    {
        return Err("map_link_refused".into());
    }
    codec::parse(std::str::from_utf8(&raw[split + 4..]).map_err(|_| "map_link_utf8")?)
}
impl Default for MapBridge {
    fn default() -> Self {
        let latest = Arc::new(Mutex::new(None));
        let config = std::env::var_os("WLS_MAP_BRIDGE_FILE")
            .and_then(|p| std::fs::read(p).ok())
            .filter(|b| b.len() <= 4096)
            .and_then(|b| {
                std::str::from_utf8(&b)
                    .ok()
                    .and_then(|s| codec::parse(s).ok())
            });
        let capability = config
            .filter(|c| c["origin"] == "http://127.0.0.1:8174")
            .and_then(|c| c["capability"].as_str().map(str::to_owned))
            .filter(|s| {
                s.len() == 43
                    && s.bytes()
                        .all(|b| b.is_ascii_alphanumeric() || b"_-".contains(&b))
            });
        let Some(capability) = capability else {
            return Self { tx: None, latest };
        };
        let (tx, rx) = sync_channel::<LocalSelection>(1);
        let output = latest.clone();
        std::thread::spawn(move || {
            let start = SystemTime::now()
                .duration_since(UNIX_EPOCH)
                .map(|d| d.as_nanos())
                .unwrap_or(0);
            let mut sequence = 0u64;
            let mut local = None;
            let mut previous = None;
            loop {
                match rx.recv_timeout(Duration::from_millis(500)) {
                    Ok(v) => local = Some(v),
                    Err(RecvTimeoutError::Disconnected) => break,
                    Err(RecvTimeoutError::Timeout) => {}
                }
                let mut response = exchange("/native/state", None, &capability);
                if let (Ok(remote), Some(current)) = (&response, &local) {
                    if previous.as_ref() != Some(current)
                        && remote["state"]["projectionId"] == current.projection_id
                        && remote["state"]["selectedId"] != json!(current.selected_id)
                    {
                        sequence += 1;
                        if let Some(generation) = crate::codec::safe_u64(&remote["state"]["generation"]).filter(|n| *n < 9_007_199_254_740_991) {
                            let event = json!({"schema":"wls.map-event.v1","requestId":format!("native:{start}:{sequence}"),"session":remote["state"]["session"],"generation":generation+1,"capability":"view","origin":"native","action":"select","payload":{"domainId":current.selected_id,"projectionId":current.projection_id}});
                            response = exchange("/native/event", Some(&event), &capability);
                        } else { response = Err("invalid_map_generation".into()); }
                    }
                    if response.is_ok(){previous = Some(current.clone());}
                }
                if let Ok(mut slot) = output.lock() {
                    *slot = Some(response);
                }
                std::thread::sleep(Duration::from_millis(500));
            }
        });
        Self {
            tx: Some(tx),
            latest,
        }
    }
}
impl MapBridge {
    pub fn enabled(&self) -> bool {
        self.tx.is_some()
    }
    pub fn send(&self, selection: LocalSelection) {
        if let Some(tx) = &self.tx {
            let _ = tx.try_send(selection);
        }
    }
    pub fn poll(&self) -> Option<Result<Value, String>> {
        self.latest.lock().ok().and_then(|mut v| v.take())
    }
}
