use crate::ai::prompt::{ADOBE_CATEGORIES, SHUTTERSTOCK_CATEGORIES};
use crate::models::{MediaKind, MetadataSettings, QueuedFile};
use anyhow::{anyhow, Result};
use regex::Regex;
use serde::Deserialize;
use std::collections::HashSet;

#[derive(Debug, Clone, Deserialize)]
pub struct RawAiMetadata {
    pub title: Option<String>,
    pub description: Option<String>,
    pub keywords: Option<Vec<String>>,
    pub adobe_category_id: Option<u32>,
    pub shutterstock_categories: Option<Vec<String>>,
    pub is_editorial: Option<bool>,
    pub is_illustration: Option<bool>,
}

#[derive(Debug, Clone)]
pub struct ValidatedMetadata {
    pub title: String,
    pub description: String,
    pub keywords: Vec<String>,
    pub adobe_category_id: u32,
    pub adobe_category_name: String,
    pub shutterstock_categories: Vec<String>,
    pub is_editorial: bool,
    pub is_illustration: bool,
}

pub fn parse_raw_json(raw: &str) -> Result<RawAiMetadata> {
    let trimmed = raw.trim();
    if let Ok(parsed) = serde_json::from_str::<RawAiMetadata>(trimmed) {
        return Ok(parsed);
    }
    // Strip markdown code fences if model ignored JSON-only instruction
    let re_fence = Regex::new(r"(?s)```(?:json)?\s*(\{.*?\})\s*```").unwrap();
    if let Some(cap) = re_fence.captures(trimmed) {
        if let Ok(parsed) = serde_json::from_str::<RawAiMetadata>(&cap[1]) {
            return Ok(parsed);
        }
    }
    // Fallback: locate outer JSON object braces
    if let (Some(start), Some(end)) = (trimmed.find('{'), trimmed.rfind('}')) {
        if end > start {
            let slice = &trimmed[start..=end];
            if let Ok(parsed) = serde_json::from_str::<RawAiMetadata>(slice) {
                return Ok(parsed);
            }
        }
    }
    Err(anyhow!("Could not parse AI JSON response: {}", trimmed.chars().take(200).collect::<String>()))
}

/// Converts common smart punctuation to safe ASCII and drops unsafe non-ASCII bytes.
pub fn to_clean_ascii(input: &str) -> String {
    let replaced = input
        .replace(['\u{2018}', '\u{2019}'], "'")
        .replace(['\u{201C}', '\u{201D}'], "\"")
        .replace(['\u{2013}', '\u{2014}'], "-")
        .replace('\u{2026}', "...");
    let filtered: String = replaced
        .chars()
        .filter(|c| c.is_ascii() && (*c == ' ' || !c.is_ascii_control()))
        .collect();
    filtered.split_whitespace().collect::<Vec<_>>().join(" ")
}

fn trim_word_boundary(text: &str, max_len: usize) -> String {
    let s = text.trim();
    if s.len() <= max_len {
        return s.to_string();
    }
    let slice = &s[..max_len];
    if let Some(space_idx) = slice.rfind(' ') {
        if space_idx > max_len / 2 {
            return slice[..space_idx].trim_end_matches([',', ';', ':', '-', ' ']).to_string();
        }
    }
    slice.trim_end_matches([',', ';', ':', '-', ' ']).to_string()
}

fn apply_period(text: &str, want_period: bool) -> String {
    let cleaned = text.trim().trim_end_matches(['.', '!', '?', ' ']).to_string();
    if cleaned.is_empty() {
        return cleaned;
    }
    if want_period {
        format!("{}.", cleaned)
    } else {
        cleaned
    }
}

pub fn validate_and_normalize(
    raw: RawAiMetadata,
    file: &QueuedFile,
    meta: &MetadataSettings,
) -> ValidatedMetadata {
    let max_title = meta.title_length.clamp(20, 200) as usize;
    let max_desc = meta.description_length.clamp(40, 500) as usize;
    let target_kw = meta.keyword_count.clamp(5, 50) as usize;

    let base_title = to_clean_ascii(raw.title.as_deref().unwrap_or("Commercial stock asset"));
    let mut title = trim_word_boundary(&base_title, if meta.end_title_with_period { max_title.saturating_sub(1) } else { max_title });
    title = apply_period(&title, meta.end_title_with_period);

    let base_desc = to_clean_ascii(raw.description.as_deref().unwrap_or(&title));
    let mut description = trim_word_boundary(&base_desc, if meta.end_description_with_period { max_desc.saturating_sub(1) } else { max_desc });
    description = apply_period(&description, meta.end_description_with_period);

    // Excluded keywords (case-insensitive)
    let excluded: HashSet<String> = meta
        .excluded_keywords
        .iter()
        .map(|k| to_clean_ascii(k).to_lowercase())
        .filter(|k| !k.is_empty())
        .collect();

    let mut seen = HashSet::new();
    let mut keywords: Vec<String> = Vec::new();

    let mut push_kw = |candidate: &str| {
        if keywords.len() >= target_kw {
            return;
        }
        let cleaned = to_clean_ascii(candidate)
            .to_lowercase()
            .trim_matches(|c: char| !c.is_ascii_alphanumeric() && c != ' ' && c != '-')
            .to_string();
        if cleaned.len() < 2 {
            return;
        }
        if excluded.contains(&cleaned) {
            return;
        }
        let word_count = cleaned.split_whitespace().count();
        match meta.keyword_format.as_str() {
            "single" => {
                if word_count == 1 && seen.insert(cleaned.clone()) {
                    keywords.push(cleaned);
                } else if word_count > 1 {
                    for w in cleaned.split_whitespace() {
                        if keywords.len() >= target_kw {
                            break;
                        }
                        if w.len() >= 2 && !excluded.contains(w) && seen.insert(w.to_string()) {
                            keywords.push(w.to_string());
                        }
                    }
                }
            }
            "double" => {
                if word_count == 2 && seen.insert(cleaned.clone()) {
                    keywords.push(cleaned);
                } else if word_count > 2 {
                    let parts: Vec<&str> = cleaned.split_whitespace().collect();
                    let pair = format!("{} {}", parts[0], parts[1]);
                    if !excluded.contains(&pair) && seen.insert(pair.clone()) {
                        keywords.push(pair);
                    }
                } else if word_count == 1 && keywords.len() < target_kw {
                    // Only keep if strictly needed after loop; skip for now
                }
            }
            _ => {
                if seen.insert(cleaned.clone()) {
                    keywords.push(cleaned);
                }
            }
        }
    };

    // Priority 1: Forced included keywords
    for rule in &meta.included_keywords {
        let should_add = rule.scope == "keywords_only"
            || (rule.scope == "file_types" && !file.extension.is_empty());
        if should_add {
            push_kw(&rule.keyword);
        }
    }

    // Priority 2: Model-generated keywords
    if let Some(ref kws) = raw.keywords {
        for kw in kws {
            push_kw(kw);
        }
    }

    // Backfill from title words if double/single filtering left fewer than desired
    if keywords.len() < target_kw.min(12) {
        let stop = ["the", "and", "for", "with", "from", "this", "that", "into", "over", "under"];
        for word in title.to_lowercase().split(|c: char| !c.is_ascii_alphanumeric()) {
            if keywords.len() >= target_kw {
                break;
            }
            if word.len() >= 3 && !stop.contains(&word) && !excluded.contains(word) && seen.insert(word.to_string()) {
                keywords.push(word.to_string());
            }
        }
    }

    // Normalize Adobe Stock category
    let adobe_id = raw
        .adobe_category_id
        .filter(|id| (1..=21).contains(id))
        .unwrap_or_else(|| match file.media_kind {
            MediaKind::Vector | MediaKind::Document => 8, // Graphic Resources
            MediaKind::Video => 19,                       // Technology
            _ => 8,
        });
    let adobe_name = ADOBE_CATEGORIES
        .iter()
        .find(|(id, _)| *id == adobe_id)
        .map(|(_, name)| *name)
        .unwrap_or("Graphic Resources")
        .to_string();

    // Normalize Shutterstock categories (max 2)
    let mut ss_cats: Vec<String> = raw
        .shutterstock_categories
        .unwrap_or_default()
        .into_iter()
        .filter_map(|c| {
            let lower = c.trim().to_lowercase();
            SHUTTERSTOCK_CATEGORIES
                .iter()
                .find(|sc| sc.to_lowercase() == lower || sc.to_lowercase().contains(&lower))
                .map(|s| s.to_string())
        })
        .take(2)
        .collect();
    if ss_cats.is_empty() {
        ss_cats.push(match file.media_kind {
            MediaKind::Vector | MediaKind::Document => "Signs/Symbols".into(),
            _ => "Miscellaneous".into(),
        });
    }

    let is_illustration = raw
        .is_illustration
        .unwrap_or(matches!(file.media_kind, MediaKind::Vector | MediaKind::Document));

    ValidatedMetadata {
        title,
        description,
        keywords,
        adobe_category_id: adobe_id,
        adobe_category_name: adobe_name,
        shutterstock_categories: ss_cats,
        is_editorial: raw.is_editorial.unwrap_or(false),
        is_illustration,
    }
}
