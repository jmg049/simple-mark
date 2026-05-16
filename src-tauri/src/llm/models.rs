use serde::Serialize;

#[derive(Serialize, Clone, Copy)]
pub struct ModelInfo {
    pub id: &'static str,
    pub label: &'static str,
    pub description: &'static str,
    pub repo: &'static str,
    pub file: &'static str,
    pub tok_repo: &'static str,
    pub approx_mb: u32,
    pub gpu_recommended: bool,
}

// Curated, European-only list. Order is the order shown in Settings.
// First entry is the default for fresh installs.
pub const MODELS: &[ModelInfo] = &[
    ModelInfo {
        id:              "smollm2-1.7b",
        label:           "SmolLM2 1.7B Instruct",
        description:     "Default. Small (~1 GB Q4), CPU-friendly. HuggingFace (FR). Limited HTML/CSS quality but works on any laptop.",
        repo:            "HuggingFaceTB/SmolLM2-1.7B-Instruct-GGUF",
        file:            "smollm2-1.7b-instruct-q4_k_m.gguf",
        tok_repo:        "HuggingFaceTB/SmolLM2-1.7B-Instruct",
        approx_mb:       1100,
        gpu_recommended: false,
    },
    ModelInfo {
        id:              "smollm2-360m",
        label:           "SmolLM2 360M Instruct (tiny)",
        description:     "Very small (~400 MB, Q8_0). Fast on any hardware; output is rough. Good for testing the pipeline.",
        repo:            "HuggingFaceTB/SmolLM2-360M-Instruct-GGUF",
        file:            "smollm2-360m-instruct-q8_0.gguf",
        tok_repo:        "HuggingFaceTB/SmolLM2-360M-Instruct",
        approx_mb:       400,
        gpu_recommended: false,
    },
    ModelInfo {
        id:              "ministral-3b",
        label:           "Ministral 3B Instruct (Mistral AI)",
        description:     "Mid-tier (~2 GB Q4). Slow on CPU, fast on a 3 GB+ GPU. Noticeable quality lift over SmolLM2.",
        repo:            "mistralai/Ministral-3-3B-Instruct-2512-GGUF",
        file:            "Ministral-3-3B-Instruct-2512-Q4_K_M.gguf",
        tok_repo:        "mistralai/Ministral-3-3B-Instruct-2512",
        approx_mb:       2000,
        gpu_recommended: true,
    },
    ModelInfo {
        id:              "mistral-7b-v0.3",
        label:           "Mistral 7B Instruct v0.3",
        description:     "Best Mistral-family quality in this list (~4.5 GB Q4). Needs ~5 GB VRAM. Mistral AI (FR).",
        repo:            "bartowski/Mistral-7B-Instruct-v0.3-GGUF",
        file:            "Mistral-7B-Instruct-v0.3-Q4_K_M.gguf",
        tok_repo:        "mistralai/Mistral-7B-Instruct-v0.3",
        approx_mb:       4500,
        gpu_recommended: true,
    },
    ModelInfo {
        id:              "gemma-4-e4b",
        label:           "Gemma 4 E4B Instruct (Google)",
        description:     "Gemma 4 MoE — 4B active params, 5.4 GB Q4_K_M. Strong instruction following. GPU with 6+ GB VRAM recommended. Non-European (US).",
        repo:            "bartowski/google_gemma-4-E4B-it-GGUF",
        file:            "google_gemma-4-E4B-it-Q4_K_M.gguf",
        tok_repo:        "google/gemma-4-E4B-it",
        approx_mb:       5400,
        gpu_recommended: true,
    },
];

pub fn find(id: &str) -> Option<&'static ModelInfo> {
    MODELS.iter().find(|m| m.id == id)
}
