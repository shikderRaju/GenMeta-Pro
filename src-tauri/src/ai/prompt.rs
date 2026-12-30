use crate::models::{CustomPrompts, MediaKind, MediaTechnicalInfo, MetadataSettings, QueuedFile};

pub const ADOBE_CATEGORIES: &[(u32, &str)] = &[
    (1, "Animals"),
    (2, "Buildings and Architecture"),
    (3, "Business"),
    (4, "Drinks"),
    (5, "The Environment"),
    (6, "States of Mind"),
    (7, "Food"),
    (8, "Graphic Resources"),
    (9, "Hobbies and Leisure"),
    (10, "Industry"),
    (11, "Landscape"),
    (12, "Lifestyle"),
    (13, "People"),
    (14, "Plants and Flowers"),
    (15, "Culture and Religion"),
    (16, "Science"),
    (17, "Social Issues"),
    (18, "Sports"),
    (19, "Technology"),
    (20, "Transport"),
    (21, "Travel"),
];

pub const SHUTTERSTOCK_CATEGORIES: &[&str] = &[
    "Abstract", "Animals/Wildlife", "Arts", "Backgrounds/Textures", "Beauty/Fashion",
    "Buildings/Landmarks", "Business/Finance", "Celebrities", "Education", "Food and drink",
    "Healthcare/Medical", "Holidays", "Industrial", "Interiors", "Miscellaneous", "Nature",
    "Objects", "Parks/Outdoor", "People", "Religion", "Science", "Signs/Symbols",
    "Sports/Recreation", "Technology", "Transportation", "Vintage",
];

pub fn pick_custom_prompt(prompts: &CustomPrompts, file: &QueuedFile) -> String {
    let ext = file.extension.trim_start_matches('.').to_lowercase();
    match ext.as_str() {
        "jpg" | "jpeg" => prompts.jpg.trim().to_string(),
        "png" => prompts.png.trim().to_string(),
        "eps" | "svg" | "ps" => prompts.vector.trim().to_string(),
        "pdf" | "ai" => {
            if !prompts.pdf_ai.trim().is_empty() {
                prompts.pdf_ai.trim().to_string()
            } else {
                prompts.vector.trim().to_string()
            }
        }
        "psd" | "psb" | "tif" | "tiff" => prompts.psd_tiff.trim().to_string(),
        _ => match file.media_kind {
            MediaKind::Video => prompts.video.trim().to_string(),
            MediaKind::Audio => prompts.audio.trim().to_string(),
            MediaKind::Vector | MediaKind::Document => prompts.vector.trim().to_string(),
            _ => prompts.jpg.trim().to_string(),
        },
    }
}

pub fn build_system_prompt() -> String {
    "You are an expert microstock SEO metadata specialist for Adobe Stock, Shutterstock, Getty/iStock, Freepik/Magnific, Pond5, 123RF, Dreamstime, and Vecteezy. Always respond with STRICT, valid JSON only (no markdown fences, no commentary). Use pure ASCII English characters only (no emojis, no smart quotes, no trademarks, no brand names, no celebrity names).".into()
}

pub fn build_user_prompt(
    file: &QueuedFile,
    tech: &MediaTechnicalInfo,
    meta: &MetadataSettings,
    custom_prompts: &CustomPrompts,
) -> String {
    let mut tech_lines = vec![
        format!("Filename: {}", file.file_name),
        format!("Format: {} ({:?})", file.extension, file.media_kind),
    ];
    if let (Some(w), Some(h)) = (tech.width, tech.height) {
        tech_lines.push(format!("Dimensions: {}x{}", w, h));
    }
    if let Some(ref cs) = tech.color_space {
        tech_lines.push(format!("Color Space: {}", cs));
    }
    if let Some(ref bb) = tech.bounding_box {
        tech_lines.push(format!("BoundingBox: {}", bb));
    }
    if let Some(d) = tech.duration_secs {
        tech_lines.push(format!("Duration: {:.2}s", d));
    }
    if let Some(fps) = tech.fps {
        tech_lines.push(format!("FPS: {:.2}", fps));
    }
    if let Some(ref c) = tech.codec {
        tech_lines.push(format!("Codec: {}", c));
    }
    if let Some(sr) = tech.sample_rate {
        tech_lines.push(format!("Sample Rate: {} Hz", sr));
    }
    if let Some(ref exif) = tech.existing_exif {
        let brief = serde_json::to_string(exif).unwrap_or_default();
        if brief.len() > 2 && brief.len() <= 500 {
            tech_lines.push(format!("Existing Metadata: {}", brief));
        }
    }

    let title_rule = if meta.title_length_mode == "fixed" {
        format!("Target EXACTLY around {} characters (do not exceed {} chars).", meta.title_length, meta.title_length)
    } else {
        format!("Descriptive commercial title, maximum {} characters.", meta.title_length)
    };

    let kw_format_rule = match meta.keyword_format.as_str() {
        "single" => "Use SINGLE-WORD keywords only (1 word per keyword).",
        "double" => "Use TWO-WORD keyword phrases only (2 words per keyword).",
        "mixed" => "Use a balanced MIX of single-word and two-word keywords.",
        _ => "Use the highest-converting natural mix of single-word and short phrase keywords.",
    };

    let include_list: Vec<String> = meta
        .included_keywords
        .iter()
        .filter(|k| k.scope == "keywords_only" || file.extension.to_lowercase().contains(&k.keyword.to_lowercase()))
        .map(|k| k.keyword.clone())
        .collect();

    let custom_extra = pick_custom_prompt(custom_prompts, file);

    let mut prompt = format!(
        "Analyze the attached media preview and technical details to generate high-ranking microstock SEO metadata.\n\n\
         ASSET INFO:\n{}\n\n\
         STRICT REQUIREMENTS:\n\
         - Title: {} {}\n\
         - Description: Clear, factual, buyer-focused description around {} characters (max {}). {}\n\
         - Keywords: Generate EXACTLY {} relevant, non-repetitive, lowercase keywords sorted from most important to least important. {}\n\
         - Adobe Stock Category ID: integer 1-21 from {:?}.\n\
         - Shutterstock Categories: up to 2 exact strings from {:?}.\n\
         - Detect whether the asset is editorial (news/logos/public events) and whether it is an illustration/vector.\n",
        tech_lines.join("\n"),
        title_rule,
        if meta.end_title_with_period { "End title with a period (.)." } else { "Do NOT end title with a period." },
        meta.description_length,
        meta.description_length.max(60),
        if meta.end_description_with_period { "End description with a period (.)." } else { "Do NOT end description with a period." },
        meta.keyword_count,
        kw_format_rule,
        ADOBE_CATEGORIES,
        SHUTTERSTOCK_CATEGORIES
    );

    if !include_list.is_empty() {
        prompt.push_str(&format!("- MUST include these keywords: {}\n", include_list.join(", ")));
    }
    if !meta.excluded_keywords.is_empty() {
        prompt.push_str(&format!("- MUST EXCLUDE these keywords: {}\n", meta.excluded_keywords.join(", ")));
    }
    if !custom_extra.is_empty() {
        prompt.push_str(&format!("- Format-specific custom instruction: {}\n", custom_extra));
    }

    prompt.push_str(
        "\nReturn ONLY this JSON object schema:\n\
         {\n\
           \"title\": \"string\",\n\
           \"description\": \"string\",\n\
           \"keywords\": [\"kw1\", \"kw2\"],\n\
           \"adobe_category_id\": 8,\n\
           \"shutterstock_categories\": [\"Graphic Resources\", \"Signs/Symbols\"],\n\
           \"is_editorial\": false,\n\
           \"is_illustration\": true\n\
         }"
    );
    prompt
}
