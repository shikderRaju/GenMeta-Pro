use crate::db::Database;
use anyhow::{anyhow, Result};
use chrono::Utc;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::Arc;

#[derive(Debug, Clone)]
pub struct SelectedKey {
    pub id: String,
    pub key: String,
}

#[derive(Debug, Clone)]
pub struct KeyPool {
    db: Arc<Database>,
    cursor: Arc<AtomicUsize>,
}

impl KeyPool {
    pub fn new(db: Arc<Database>) -> Self {
        Self {
            db,
            cursor: Arc::new(AtomicUsize::new(0)),
        }
    }

    /// Returns ordered active candidate keys for rotation/failover.
    /// Keys currently in cooldown are pushed to the back so healthy keys are always tried first.
    pub fn get_rotation_candidates(&self, provider: &str) -> Result<Vec<SelectedKey>> {
        if provider == "ollama" {
            return Ok(vec![SelectedKey {
                id: "ollama-local".into(),
                key: String::new(),
            }]);
        }

        let rows = self.db.get_raw_active_keys(provider)?;
        if rows.is_empty() {
            return Err(anyhow!(
                "No active API keys configured for provider '{}'. Open Settings → API Configuration and add at least one key.",
                provider
            ));
        }

        let now = Utc::now().timestamp();
        let mut healthy = Vec::new();
        let mut cooling = Vec::new();

        for (id, key, cooldown_until) in rows {
            if cooldown_until.map(|t| t > now).unwrap_or(false) {
                cooling.push(SelectedKey { id, key });
            } else {
                healthy.push(SelectedKey { id, key });
            }
        }

        if !healthy.is_empty() {
            let start = self.cursor.fetch_add(1, Ordering::Relaxed) % healthy.len();
            healthy.rotate_left(start);
        }

        healthy.extend(cooling);
        Ok(healthy)
    }

    pub fn mark_success(&self, key_id: &str) {
        if key_id != "ollama-local" {
            let _ = self.db.record_key_success(key_id);
        }
    }

    /// Determines cooldown duration based on error type:
    /// - 401/403 (invalid/unauthorized key): 30 min cooldown
    /// - 429 / quota / rate limit: 60s cooldown
    /// - transient errors: 15s cooldown
    pub fn mark_failure(&self, key_id: &str, status_code: Option<u16>, err_msg: &str) {
        if key_id == "ollama-local" {
            return;
        }
        let lower = err_msg.to_lowercase();
        let cooldown = match status_code {
            Some(401) | Some(403) => 1800,
            Some(429) => 60,
            _ if lower.contains("quota")
                || lower.contains("rate limit")
                || lower.contains("resource_exhausted")
                || lower.contains("insufficient_quota") =>
            {
                60
            }
            _ => 15,
        };
        let _ = self.db.record_key_error(key_id, err_msg, cooldown);
    }

    pub fn is_failover_worthy(status_code: Option<u16>, err_msg: &str) -> bool {
        if let Some(code) = status_code {
            if matches!(code, 401 | 402 | 403 | 408 | 429 | 500 | 502 | 503 | 504) {
                return true;
            }
        }
        let l = err_msg.to_lowercase();
        l.contains("quota")
            || l.contains("rate limit")
            || l.contains("resource_exhausted")
            || l.contains("unauthorized")
            || l.contains("invalid api key")
            || l.contains("billing")
            || l.contains("overloaded")
            || l.contains("timeout")
    }
}
