use crate::models::{ApiKeyRecord, AppSettings, GeneratedItem, HistoryJob};
use anyhow::{Context, Result};
use chrono::Utc;
use rusqlite::{params, Connection};
use std::path::Path;
use std::sync::Mutex;
use uuid::Uuid;

pub struct Database {
    conn: Mutex<Connection>,
}

impl Database {
    pub fn open(db_path: &Path) -> Result<Self> {
        if let Some(parent) = db_path.parent() {
            std::fs::create_dir_all(parent)?;
        }
        let conn = Connection::open(db_path)
            .with_context(|| format!("Failed to open SQLite DB at {}", db_path.display()))?;
        conn.execute_batch("PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;")?;
        let db = Self {
            conn: Mutex::new(conn),
        };
        db.init_schema()?;
        Ok(db)
    }

    fn init_schema(&self) -> Result<()> {
        let conn = self.conn.lock().unwrap();
        conn.execute_batch(
            r#"
            CREATE TABLE IF NOT EXISTS settings (
                key TEXT PRIMARY KEY,
                value_json TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS api_keys (
                id TEXT PRIMARY KEY,
                provider TEXT NOT NULL,
                label TEXT NOT NULL DEFAULT '',
                key_value TEXT NOT NULL,
                is_active INTEGER NOT NULL DEFAULT 1,
                usage_count INTEGER NOT NULL DEFAULT 0,
                last_error TEXT,
                cooldown_until INTEGER,
                created_at TEXT NOT NULL
            );
            CREATE INDEX IF NOT EXISTS idx_api_keys_provider ON api_keys(provider);

            CREATE TABLE IF NOT EXISTS generation_history (
                id TEXT PRIMARY KEY,
                folder_name TEXT NOT NULL,
                folder_path TEXT NOT NULL,
                total_files INTEGER NOT NULL,
                success_count INTEGER NOT NULL,
                error_count INTEGER NOT NULL,
                csv_output_dir TEXT,
                created_at TEXT NOT NULL
            );
            CREATE INDEX IF NOT EXISTS idx_history_created ON generation_history(created_at DESC);

            CREATE TABLE IF NOT EXISTS generated_items (
                id TEXT PRIMARY KEY,
                job_id TEXT NOT NULL,
                source_path TEXT NOT NULL,
                file_name TEXT NOT NULL,
                extension TEXT NOT NULL,
                media_kind TEXT NOT NULL,
                width INTEGER,
                height INTEGER,
                color_space TEXT,
                duration_secs REAL,
                fps REAL,
                codec TEXT,
                title TEXT NOT NULL,
                description TEXT NOT NULL,
                keywords_json TEXT NOT NULL,
                adobe_category_id INTEGER NOT NULL,
                adobe_category_name TEXT NOT NULL,
                shutterstock_categories_json TEXT NOT NULL,
                is_editorial INTEGER NOT NULL DEFAULT 0,
                is_illustration INTEGER NOT NULL DEFAULT 0,
                is_mature INTEGER NOT NULL DEFAULT 0,
                status TEXT NOT NULL,
                error TEXT,
                provider_used TEXT NOT NULL,
                model_used TEXT NOT NULL,
                created_at TEXT NOT NULL,
                FOREIGN KEY (job_id) REFERENCES generation_history(id) ON DELETE CASCADE
            );
            CREATE INDEX IF NOT EXISTS idx_items_job ON generated_items(job_id);
            "#,
        )?;
        Ok(())
    }

    pub fn get_settings(&self) -> Result<AppSettings> {
        let conn = self.conn.lock().unwrap();
        let mut stmt = conn.prepare("SELECT value_json FROM settings WHERE key = 'app_settings'")?;
        let mut rows = stmt.query([])?;
        if let Some(row) = rows.next()? {
            let json_str: String = row.get(0)?;
            let parsed: AppSettings = serde_json::from_str(&json_str).unwrap_or_default();
            Ok(parsed)
        } else {
            Ok(AppSettings::default())
        }
    }

    pub fn save_settings(&self, settings: &AppSettings) -> Result<()> {
        let conn = self.conn.lock().unwrap();
        let json_str = serde_json::to_string(settings)?;
        let now = Utc::now().to_rfc3339();
        conn.execute(
            "INSERT INTO settings (key, value_json, updated_at) VALUES ('app_settings', ?1, ?2)
             ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at",
            params![json_str, now],
        )?;
        Ok(())
    }

    pub fn mask_key(raw: &str) -> String {
        let trimmed = raw.trim();
        let chars: Vec<char> = trimmed.chars().collect();
        if chars.len() <= 8 {
            return "****".into();
        }
        let prefix: String = chars.iter().take(4).collect();
        let suffix: String = chars.iter().rev().take(4).collect::<Vec<_>>().into_iter().rev().collect();
        format!("{}...****...{}", prefix, suffix)
    }

    pub fn list_api_keys(&self, provider: Option<&str>, reveal: bool) -> Result<Vec<ApiKeyRecord>> {
        let conn = self.conn.lock().unwrap();
        let sql = if provider.is_some() {
            "SELECT id, provider, label, key_value, is_active, usage_count, last_error, cooldown_until, created_at
             FROM api_keys WHERE provider = ?1 ORDER BY created_at ASC"
        } else {
            "SELECT id, provider, label, key_value, is_active, usage_count, last_error, cooldown_until, created_at
             FROM api_keys ORDER BY provider ASC, created_at ASC"
        };
        let mut stmt = conn.prepare(sql)?;
        let mapper = |row: &rusqlite::Row| -> rusqlite::Result<ApiKeyRecord> {
            let key_value: String = row.get(3)?;
            Ok(ApiKeyRecord {
                id: row.get(0)?,
                provider: row.get(1)?,
                label: row.get(2)?,
                masked_key: Self::mask_key(&key_value),
                key_value: if reveal { Some(key_value) } else { None },
                is_active: row.get::<_, i64>(4)? != 0,
                usage_count: row.get::<_, i64>(5)? as u64,
                last_error: row.get(6)?,
                cooldown_until: row.get(7)?,
                created_at: row.get(8)?,
            })
        };
        let out = if let Some(p) = provider {
            stmt.query_map(params![p], mapper)?.collect::<rusqlite::Result<Vec<_>>>()?
        } else {
            stmt.query_map([], mapper)?.collect::<rusqlite::Result<Vec<_>>>()?
        };
        Ok(out)
    }

    pub fn get_raw_active_keys(&self, provider: &str) -> Result<Vec<(String, String, Option<i64>)>> {
        let conn = self.conn.lock().unwrap();
        let mut stmt = conn.prepare(
            "SELECT id, key_value, cooldown_until FROM api_keys
             WHERE provider = ?1 AND is_active = 1
             ORDER BY usage_count ASC, created_at ASC",
        )?;
        let rows = stmt.query_map(params![provider], |row| {
            Ok((row.get(0)?, row.get(1)?, row.get(2)?))
        })?;
        Ok(rows.collect::<rusqlite::Result<Vec<_>>>()?)
    }

    pub fn reveal_api_key(&self, id: &str) -> Result<String> {
        let conn = self.conn.lock().unwrap();
        let val: String = conn.query_row(
            "SELECT key_value FROM api_keys WHERE id = ?1",
            params![id],
            |r| r.get(0),
        )?;
        Ok(val)
    }

    pub fn add_api_key(&self, provider: &str, label: &str, key_value: &str) -> Result<ApiKeyRecord> {
        let conn = self.conn.lock().unwrap();
        let id = Uuid::new_v4().to_string();
        let now = Utc::now().to_rfc3339();
        let trimmed = key_value.trim();
        conn.execute(
            "INSERT INTO api_keys (id, provider, label, key_value, is_active, usage_count, created_at)
             VALUES (?1, ?2, ?3, ?4, 1, 0, ?5)",
            params![id, provider, label.trim(), trimmed, now],
        )?;
        Ok(ApiKeyRecord {
            id,
            provider: provider.into(),
            label: label.trim().into(),
            key_value: None,
            masked_key: Self::mask_key(trimmed),
            is_active: true,
            usage_count: 0,
            last_error: None,
            cooldown_until: None,
            created_at: now,
        })
    }

    pub fn update_api_key(&self, id: &str, label: &str, key_value: Option<&str>, is_active: bool) -> Result<()> {
        let conn = self.conn.lock().unwrap();
        if let Some(kv) = key_value {
            if !kv.trim().is_empty() {
                conn.execute(
                    "UPDATE api_keys SET label = ?1, key_value = ?2, is_active = ?3, last_error = NULL, cooldown_until = NULL WHERE id = ?4",
                    params![label.trim(), kv.trim(), if is_active { 1 } else { 0 }, id],
                )?;
                return Ok(());
            }
        }
        conn.execute(
            "UPDATE api_keys SET label = ?1, is_active = ?2 WHERE id = ?3",
            params![label.trim(), if is_active { 1 } else { 0 }, id],
        )?;
        Ok(())
    }

    pub fn delete_api_key(&self, id: &str) -> Result<()> {
        let conn = self.conn.lock().unwrap();
        conn.execute("DELETE FROM api_keys WHERE id = ?1", params![id])?;
        Ok(())
    }

    pub fn record_key_success(&self, id: &str) -> Result<()> {
        let conn = self.conn.lock().unwrap();
        conn.execute(
            "UPDATE api_keys SET usage_count = usage_count + 1, last_error = NULL, cooldown_until = NULL WHERE id = ?1",
            params![id],
        )?;
        Ok(())
    }

    pub fn record_key_error(&self, id: &str, err_msg: &str, cooldown_secs: i64) -> Result<()> {
        let conn = self.conn.lock().unwrap();
        let until = Utc::now().timestamp() + cooldown_secs;
        let truncated: String = err_msg.chars().take(240).collect();
        conn.execute(
            "UPDATE api_keys SET last_error = ?1, cooldown_until = ?2 WHERE id = ?3",
            params![truncated, until, id],
        )?;
        Ok(())
    }

    pub fn create_history_job(&self, job: &HistoryJob) -> Result<()> {
        let conn = self.conn.lock().unwrap();
        conn.execute(
            "INSERT INTO generation_history (id, folder_name, folder_path, total_files, success_count, error_count, csv_output_dir, created_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)",
            params![
                job.id,
                job.folder_name,
                job.folder_path,
                job.total_files,
                job.success_count,
                job.error_count,
                job.csv_output_dir,
                job.created_at
            ],
        )?;
        Ok(())
    }

    pub fn finalize_history_job(&self, job_id: &str, success_count: u32, error_count: u32) -> Result<()> {
        let conn = self.conn.lock().unwrap();
        conn.execute(
            "UPDATE generation_history SET success_count = ?1, error_count = ?2 WHERE id = ?3",
            params![success_count, error_count, job_id],
        )?;
        Ok(())
    }

    pub fn update_job_csv_dir(&self, job_id: &str, csv_dir: &str) -> Result<()> {
        let conn = self.conn.lock().unwrap();
        conn.execute(
            "UPDATE generation_history SET csv_output_dir = ?1 WHERE id = ?2",
            params![csv_dir, job_id],
        )?;
        Ok(())
    }

    pub fn upsert_generated_item(&self, item: &GeneratedItem) -> Result<()> {
        let conn = self.conn.lock().unwrap();
        let keywords_json = serde_json::to_string(&item.keywords)?;
        let ss_cats_json = serde_json::to_string(&item.shutterstock_categories)?;
        conn.execute(
            r#"
            INSERT INTO generated_items (
                id, job_id, source_path, file_name, extension, media_kind,
                width, height, color_space, duration_secs, fps, codec,
                title, description, keywords_json,
                adobe_category_id, adobe_category_name, shutterstock_categories_json,
                is_editorial, is_illustration, is_mature,
                status, error, provider_used, model_used, created_at
            ) VALUES (
                ?1, ?2, ?3, ?4, ?5, ?6,
                ?7, ?8, ?9, ?10, ?11, ?12,
                ?13, ?14, ?15,
                ?16, ?17, ?18,
                ?19, ?20, ?21,
                ?22, ?23, ?24, ?25, ?26
            )
            ON CONFLICT(id) DO UPDATE SET
                title = excluded.title,
                description = excluded.description,
                keywords_json = excluded.keywords_json,
                adobe_category_id = excluded.adobe_category_id,
                adobe_category_name = excluded.adobe_category_name,
                shutterstock_categories_json = excluded.shutterstock_categories_json,
                is_editorial = excluded.is_editorial,
                is_illustration = excluded.is_illustration,
                is_mature = excluded.is_mature,
                status = excluded.status,
                error = excluded.error
            "#,
            params![
                item.id,
                item.job_id,
                item.source_path,
                item.file_name,
                item.extension,
                item.media_kind,
                item.width,
                item.height,
                item.color_space,
                item.duration_secs,
                item.fps,
                item.codec,
                item.title,
                item.description,
                keywords_json,
                item.adobe_category_id,
                item.adobe_category_name,
                ss_cats_json,
                if item.is_editorial { 1 } else { 0 },
                if item.is_illustration { 1 } else { 0 },
                if item.is_mature { 1 } else { 0 },
                item.status,
                item.error,
                item.provider_used,
                item.model_used,
                item.created_at
            ],
        )?;
        Ok(())
    }

    pub fn list_history_jobs(&self) -> Result<Vec<HistoryJob>> {
        let conn = self.conn.lock().unwrap();
        let mut stmt = conn.prepare(
            "SELECT id, folder_name, folder_path, total_files, success_count, error_count, csv_output_dir, created_at
             FROM generation_history ORDER BY created_at DESC LIMIT 200",
        )?;
        let rows = stmt.query_map([], |r| {
            Ok(HistoryJob {
                id: r.get(0)?,
                folder_name: r.get(1)?,
                folder_path: r.get(2)?,
                total_files: r.get(3)?,
                success_count: r.get(4)?,
                error_count: r.get(5)?,
                csv_output_dir: r.get(6)?,
                created_at: r.get(7)?,
            })
        })?;
        Ok(rows.collect::<rusqlite::Result<Vec<_>>>()?)
    }

    pub fn get_job_items(&self, job_id: &str) -> Result<Vec<GeneratedItem>> {
        let conn = self.conn.lock().unwrap();
        let mut stmt = conn.prepare(
            r#"
            SELECT id, job_id, source_path, file_name, extension, media_kind,
                   width, height, color_space, duration_secs, fps, codec,
                   title, description, keywords_json,
                   adobe_category_id, adobe_category_name, shutterstock_categories_json,
                   is_editorial, is_illustration, is_mature,
                   status, error, provider_used, model_used, created_at
            FROM generated_items WHERE job_id = ?1 ORDER BY file_name ASC
            "#,
        )?;
        let rows = stmt.query_map(params![job_id], |r| {
            let kw_json: String = r.get(14)?;
            let ss_json: String = r.get(17)?;
            Ok(GeneratedItem {
                id: r.get(0)?,
                job_id: r.get(1)?,
                source_path: r.get(2)?,
                file_name: r.get(3)?,
                extension: r.get(4)?,
                media_kind: r.get(5)?,
                width: r.get(6)?,
                height: r.get(7)?,
                color_space: r.get(8)?,
                duration_secs: r.get(9)?,
                fps: r.get(10)?,
                codec: r.get(11)?,
                title: r.get(12)?,
                description: r.get(13)?,
                keywords: serde_json::from_str(&kw_json).unwrap_or_default(),
                adobe_category_id: r.get(15)?,
                adobe_category_name: r.get(16)?,
                shutterstock_categories: serde_json::from_str(&ss_json).unwrap_or_default(),
                is_editorial: r.get::<_, i64>(18)? != 0,
                is_illustration: r.get::<_, i64>(19)? != 0,
                is_mature: r.get::<_, i64>(20)? != 0,
                status: r.get(21)?,
                error: r.get(22)?,
                provider_used: r.get(23)?,
                model_used: r.get(24)?,
                created_at: r.get(25)?,
            })
        })?;
        Ok(rows.collect::<rusqlite::Result<Vec<_>>>()?)
    }

    pub fn delete_history_job(&self, job_id: &str) -> Result<()> {
        let conn = self.conn.lock().unwrap();
        conn.execute("DELETE FROM generation_history WHERE id = ?1", params![job_id])?;
        Ok(())
    }

    pub fn clear_history(&self) -> Result<()> {
        let conn = self.conn.lock().unwrap();
        conn.execute_batch("DELETE FROM generated_items; DELETE FROM generation_history;")?;
        Ok(())
    }
}
impl std::fmt::Debug for Database {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_struct("Database").finish()
    }
}
