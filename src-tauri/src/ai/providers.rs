use crate::ai::key_pool::{KeyPool, SelectedKey};
use crate::models::ApiConfig;
use anyhow::{anyhow, Result};
use reqwest::Client;
use serde_json::{json, Value};
use std::time::Duration;

#[derive(Debug, Clone)]
pub struct ProviderCallResult {
    pub raw_text: String,
    pub provider: String,
    pub model: String,
}

fn resolve_model(config: &ApiConfig) -> String {
    let configured = config
        .models
        .get(&config.active_provider)
        .map(|s| s.trim().to_string())
        .unwrap_or_default();

    if !configured.is_empty() {
        return configured;
    }

    match config.active_provider.as_str() {
        "gemini" => {
            if config.gemini_version == "v3" {
                "gemini-3-flash-preview".into()
            } else {
                "gemini-2.5-flash".into()
            }
        }
        "openai" => "gpt-4o-mini".into(),
        "anthropic" => "claude-3-7-sonnet-latest".into(),
        "groq" => "llama-3.2-11b-vision-preview".into(),
        "openrouter" => "google/gemini-2.0-flash-001".into(),
        "deepseek" => "deepseek-chat".into(),
        "ollama" => "llava:latest".into(),
        _ => "gemini-2.5-flash".into(),
    }
}

pub async fn generate_with_failover(
    pool: &KeyPool,
    config: &ApiConfig,
    system_prompt: &str,
    user_prompt: &str,
    image_png_base64: Option<&str>,
) -> Result<ProviderCallResult> {
    let provider = config.active_provider.as_str();
    let model = resolve_model(config);
    let candidates = pool.get_rotation_candidates(provider)?;
    let client = Client::builder()
        .timeout(Duration::from_secs(config.request_timeout_secs.clamp(15, 300)))
        .build()?;

    let mut errors = Vec::new();
    for key_entry in candidates.iter() {
        let attempt = match provider {
            "gemini" => call_gemini(&client, &key_entry.key, &model, system_prompt, user_prompt, image_png_base64).await,
            "openai" => {
                call_openai_compat(
                    &client,
                    "https://api.openai.com/v1/chat/completions",
                    &key_entry.key,
                    &model,
                    system_prompt,
                    user_prompt,
                    image_png_base64,
                    &[],
                    true,
                )
                .await
            }
            "groq" => {
                call_openai_compat(
                    &client,
                    "https://api.groq.com/openai/v1/chat/completions",
                    &key_entry.key,
                    &model,
                    system_prompt,
                    user_prompt,
                    image_png_base64,
                    &[],
                    true,
                )
                .await
            }
            "openrouter" => {
                call_openai_compat(
                    &client,
                    "https://openrouter.ai/api/v1/chat/completions",
                    &key_entry.key,
                    &model,
                    system_prompt,
                    user_prompt,
                    image_png_base64,
                    &[
                        ("HTTP-Referer", config.openrouter_site_url.as_str()),
                        ("X-Title", "GenMeta Pro"),
                    ],
                    false,
                )
                .await
            }
            "deepseek" => {
                call_openai_compat(
                    &client,
                    "https://api.deepseek.com/chat/completions",
                    &key_entry.key,
                    &model,
                    system_prompt,
                    user_prompt,
                    None, // DeepSeek chat endpoint is text-only by default
                    &[],
                    true,
                )
                .await
            }
            "anthropic" => {
                call_anthropic(&client, &key_entry.key, &model, system_prompt, user_prompt, image_png_base64).await
            }
            "ollama" => {
                call_ollama(&client, &config.ollama_base_url, &model, system_prompt, user_prompt, image_png_base64).await
            }
            other => Err((None, format!("Unsupported AI provider: {}", other))),
        };

        match attempt {
            Ok(text) => {
                pool.mark_success(&key_entry.id);
                return Ok(ProviderCallResult {
                    raw_text: text,
                    provider: provider.to_string(),
                    model,
                });
            }
            Err((status, msg)) => {
                pool.mark_failure(&key_entry.id, status, &msg);
                errors.push(format!("key[{}]: {}", &key_entry.id.chars().take(6).collect::<String>(), msg));
                if !KeyPool::is_failover_worthy(status, &msg) {
                    break;
                }
            }
        }
    }

    Err(anyhow!("All {} API key attempt(s) failed: {}", provider, errors.join(" | ")))
}

async fn call_gemini(
    client: &Client,
    api_key: &str,
    model: &str,
    system_prompt: &str,
    user_prompt: &str,
    image_png_base64: Option<&str>,
) -> std::result::Result<String, (Option<u16>, String)> {
    let url = format!(
        "https://generativelanguage.googleapis.com/v1beta/models/{}:generateContent?key={}",
        model, api_key
    );
    let mut parts = vec![json!({ "text": user_prompt })];
    if let Some(b64) = image_png_base64 {
        parts.push(json!({
            "inline_data": {
                "mime_type": "image/png",
                "data": b64
            }
        }));
    }
    let body = json!({
        "system_instruction": { "parts": [{ "text": system_prompt }] },
        "contents": [{ "role": "user", "parts": parts }],
        "generationConfig": {
            "temperature": 0.25,
            "responseMimeType": "application/json"
        }
    });

    let resp = client.post(&url).json(&body).send().await.map_err(|e| (None, e.to_string()))?;
    let status = resp.status().as_u16();
    let txt = resp.text().await.map_err(|e| (Some(status), e.to_string()))?;
    if status >= 400 {
        return Err((Some(status), format!("HTTP {}: {}", status, txt)));
    }
    let v: Value = serde_json::from_str(&txt).map_err(|e| (Some(status), e.to_string()))?;
    v.pointer("/candidates/0/content/parts/0/text")
        .and_then(|s| s.as_str())
        .map(String::from)
        .ok_or_else(|| (Some(status), format!("Empty Gemini response: {}", txt)))
}

#[allow(clippy::too_many_arguments)]
async fn call_openai_compat(
    client: &Client,
    url: &str,
    api_key: &str,
    model: &str,
    system_prompt: &str,
    user_prompt: &str,
    image_png_base64: Option<&str>,
    extra_headers: &[(&str, &str)],
    force_json_format: bool,
) -> std::result::Result<String, (Option<u16>, String)> {
    let user_content = if let Some(b64) = image_png_base64 {
        json!([
            { "type": "text", "text": user_prompt },
            { "type": "image_url", "image_url": { "url": format!("data:image/png;base64,{}", b64) } }
        ])
    } else {
        json!(user_prompt)
    };

    let mut body = json!({
        "model": model,
        "messages": [
            { "role": "system", "content": system_prompt },
            { "role": "user", "content": user_content }
        ],
        "temperature": 0.25
    });
    if force_json_format && !model.starts_with("o1") {
        body["response_format"] = json!({ "type": "json_object" });
    }

    let mut req = client.post(url).bearer_auth(api_key).json(&body);
    for (k, v) in extra_headers {
        req = req.header(*k, *v);
    }

    let resp = req.send().await.map_err(|e| (None, e.to_string()))?;
    let status = resp.status().as_u16();
    let txt = resp.text().await.map_err(|e| (Some(status), e.to_string()))?;
    if status >= 400 {
        return Err((Some(status), format!("HTTP {}: {}", status, txt)));
    }
    let v: Value = serde_json::from_str(&txt).map_err(|e| (Some(status), e.to_string()))?;
    v.pointer("/choices/0/message/content")
        .and_then(|s| s.as_str())
        .map(String::from)
        .ok_or_else(|| (Some(status), format!("Empty OpenAI-compat response: {}", txt)))
}

async fn call_anthropic(
    client: &Client,
    api_key: &str,
    model: &str,
    system_prompt: &str,
    user_prompt: &str,
    image_png_base64: Option<&str>,
) -> std::result::Result<String, (Option<u16>, String)> {
    let mut content = Vec::new();
    if let Some(b64) = image_png_base64 {
        content.push(json!({
            "type": "image",
            "source": {
                "type": "base64",
                "media_type": "image/png",
                "data": b64
            }
        }));
    }
    content.push(json!({ "type": "text", "text": user_prompt }));

    let body = json!({
        "model": model,
        "max_tokens": 1200,
        "temperature": 0.25,
        "system": system_prompt,
        "messages": [{ "role": "user", "content": content }]
    });

    let resp = client
        .post("https://api.anthropic.com/v1/messages")
        .header("x-api-key", api_key)
        .header("anthropic-version", "2023-06-01")
        .json(&body)
        .send()
        .await
        .map_err(|e| (None, e.to_string()))?;
    let status = resp.status().as_u16();
    let txt = resp.text().await.map_err(|e| (Some(status), e.to_string()))?;
    if status >= 400 {
        return Err((Some(status), format!("HTTP {}: {}", status, txt)));
    }
    let v: Value = serde_json::from_str(&txt).map_err(|e| (Some(status), e.to_string()))?;
    v.pointer("/content/0/text")
        .and_then(|s| s.as_str())
        .map(String::from)
        .ok_or_else(|| (Some(status), format!("Empty Anthropic response: {}", txt)))
}

async fn call_ollama(
    client: &Client,
    base_url: &str,
    model: &str,
    system_prompt: &str,
    user_prompt: &str,
    image_png_base64: Option<&str>,
) -> std::result::Result<String, (Option<u16>, String)> {
    let url = format!("{}/api/chat", base_url.trim_end_matches('/'));
    let mut user_msg = json!({
        "role": "user",
        "content": user_prompt
    });
    if let Some(b64) = image_png_base64 {
        user_msg["images"] = json!([b64]);
    }
    let body = json!({
        "model": model,
        "stream": false,
        "format": "json",
        "messages": [
            { "role": "system", "content": system_prompt },
            user_msg
        ]
    });
    let resp = client.post(&url).json(&body).send().await.map_err(|e| (None, e.to_string()))?;
    let status = resp.status().as_u16();
    let txt = resp.text().await.map_err(|e| (Some(status), e.to_string()))?;
    if status >= 400 {
        return Err((Some(status), format!("HTTP {}: {}", status, txt)));
    }
    let v: Value = serde_json::from_str(&txt).map_err(|e| (Some(status), e.to_string()))?;
    v.pointer("/message/content")
        .and_then(|s| s.as_str())
        .map(String::from)
        .ok_or_else(|| (Some(status), format!("Empty Ollama response: {}", txt)))
}

pub async fn list_ollama_models(base_url: &str) -> Result<Vec<String>> {
    let client = Client::builder().timeout(Duration::from_secs(10)).build()?;
    let url = format!("{}/api/tags", base_url.trim_end_matches('/'));
    let resp = client.get(&url).send().await?;
    let v: Value = resp.json().await?;
    let models = v
        .get("models")
        .and_then(|m| m.as_array())
        .map(|arr| {
            arr.iter()
                .filter_map(|item| item.get("name").and_then(|n| n.as_str()).map(String::from))
                .collect()
        })
        .unwrap_or_default();
    Ok(models)
}

pub async fn test_single_key(provider: &str, key: &str, model: &str, ollama_base_url: &str) -> Result<String> {
    let client = Client::builder().timeout(Duration::from_secs(20)).build()?;
    let dummy_sys = "Return valid JSON only.";
    let dummy_user = "Reply with {\"status\":\"ok\"}";
    let res = match provider {
        "gemini" => call_gemini(&client, key, model, dummy_sys, dummy_user, None).await,
        "openai" => call_openai_compat(&client, "https://api.openai.com/v1/chat/completions", key, model, dummy_sys, dummy_user, None, &[], true).await,
        "groq" => call_openai_compat(&client, "https://api.groq.com/openai/v1/chat/completions", key, model, dummy_sys, dummy_user, None, &[], true).await,
        "openrouter" => call_openai_compat(&client, "https://openrouter.ai/api/v1/chat/completions", key, model, dummy_sys, dummy_user, None, &[], false).await,
        "deepseek" => call_openai_compat(&client, "https://api.deepseek.com/chat/completions", key, model, dummy_sys, dummy_user, None, &[], true).await,
        "anthropic" => call_anthropic(&client, key, model, dummy_sys, dummy_user, None).await,
        "ollama" => call_ollama(&client, ollama_base_url, model, dummy_sys, dummy_user, None).await,
        _ => Err((None, format!("Unknown provider: {}", provider))),
    };
    let _ = SelectedKey { id: String::new(), key: String::new() };
    res.map_err(|(_, msg)| anyhow!(msg))
}
