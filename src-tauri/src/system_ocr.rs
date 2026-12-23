use dirs::cache_dir;
use once_cell::sync::OnceCell;
use paddle_ocr_rs::ocr_lite::OcrLite;
use std::sync::Mutex;

static DET_MODEL: &[u8] = include_bytes!("../models/ch_PP-OCRv5_det_mobile.onnx");
static CLS_MODEL: &[u8] = include_bytes!("../models/ch_ppocr_mobile_v2.0_cls_mobile.onnx");
static REC_MODEL: &[u8] = include_bytes!("../models/ch_PP-OCRv5_rec_mobile.onnx");

static OCR_ENGINE: OnceCell<Mutex<OcrLite>> = OnceCell::new();

fn get_ocr_engine() -> Result<&'static Mutex<OcrLite>, String> {
    OCR_ENGINE.get_or_try_init(|| {
        let threads = std::thread::available_parallelism()
            .map(|n| n.get().min(4))
            .unwrap_or(2);
        let mut ocr = OcrLite::new();
        ocr.init_models_from_memory(DET_MODEL, CLS_MODEL, REC_MODEL, threads)
            .map_err(|e| format!("Failed to initialize embedded RapidOCR models: {:?}", e))?;
        Ok(Mutex::new(ocr))
    })
}

pub fn recognize_rgb_image(img: &image::RgbImage) -> Result<String, String> {
    let engine_mutex = get_ocr_engine()?;
    let mut engine = engine_mutex
        .lock()
        .map_err(|e| format!("OCR lock poisoned: {}", e))?;

    let res = engine
        .detect(img, 50, 2048, 0.5, 0.3, 1.6, false, false)
        .map_err(|e| format!("RapidOCR detect failed: {:?}", e))?;

    if res.text_blocks.is_empty() {
        return Ok(String::new());
    }

    // Compute bounding metrics for each recognized block and group into clean reading lines
    struct LineItem {
        min_x: f32,
        center_y: f32,
        height: f32,
        text: String,
    }

    let mut items: Vec<LineItem> = res
        .text_blocks
        .into_iter()
        .filter_map(|blk| {
            let trimmed = blk.text.trim();
            if trimmed.is_empty() {
                return None;
            }
            if blk.text_score.is_nan() || blk.text_score < 0.55 {
                return None;
            }
            if trimmed.chars().count() <= 2 && blk.text_score < 0.72 {
                return None;
            }
            if blk.box_points.is_empty() {
                return Some(LineItem {
                    min_x: 0.0,
                    center_y: 0.0,
                    height: 16.0,
                    text: trimmed.to_string(),
                });
            }
            let min_x = blk
                .box_points
                .iter()
                .map(|p| p.x as f32)
                .fold(f32::MAX, f32::min);
            let min_y = blk
                .box_points
                .iter()
                .map(|p| p.y as f32)
                .fold(f32::MAX, f32::min);
            let max_y = blk
                .box_points
                .iter()
                .map(|p| p.y as f32)
                .fold(f32::MIN, f32::max);
            Some(LineItem {
                min_x,
                center_y: (min_y + max_y) * 0.5,
                height: (max_y - min_y).max(1.0),
                text: trimmed.to_string(),
            })
        })
        .collect();

    // Sort top-to-bottom first
    items.sort_by(|a, b| {
        a.center_y
            .partial_cmp(&b.center_y)
            .unwrap_or(std::cmp::Ordering::Equal)
    });

    // Cluster items that lie on the same horizontal visual line
    let mut rows: Vec<Vec<LineItem>> = Vec::new();
    for item in items {
        let same_row = rows.last().map_or(false, |last_row| {
            let avg_y: f32 =
                last_row.iter().map(|i| i.center_y).sum::<f32>() / last_row.len() as f32;
            let avg_h: f32 =
                last_row.iter().map(|i| i.height).sum::<f32>() / last_row.len() as f32;
            (item.center_y - avg_y).abs() <= avg_h.min(item.height) * 0.55
        });
        if same_row {
            rows.last_mut().unwrap().push(item);
        } else {
            rows.push(vec![item]);
        }
    }

    let mut lines: Vec<String> = Vec::with_capacity(rows.len());
    for mut row in rows {
        row.sort_by(|a, b| {
            a.min_x
                .partial_cmp(&b.min_x)
                .unwrap_or(std::cmp::Ordering::Equal)
        });
        let joined = row
            .into_iter()
            .map(|i| i.text)
            .collect::<Vec<_>>()
            .join(" ");
        lines.push(joined);
    }

    Ok(lines.join("\n"))
}

#[tauri::command(async)]
pub fn system_ocr(app_handle: tauri::AppHandle, _lang: &str) -> Result<String, String> {
    let mut app_cache_dir_path = cache_dir().expect("Get Cache Dir Failed");
    app_cache_dir_path.push(&app_handle.config().tauri.bundle.identifier);
    app_cache_dir_path.push("pot_screenshot_cut.png");

    let img = image::open(&app_cache_dir_path)
        .map_err(|e| format!("Failed to open screenshot image: {}", e))?
        .to_rgb8();

    recognize_rgb_image(&img)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_rapidocr_on_sample_image() {
        let sample = std::env::var("POT_OCR_TEST_IMG").ok();
        if let Some(path) = sample {
            let img = image::open(&path).expect("open test image").to_rgb8();
            let text = recognize_rgb_image(&img).expect("rapidocr recognize");
            println!("=== RAPIDOCR OUTPUT ===\n{}\n=== END ===", text);
            assert!(!text.trim().is_empty());
        }
    }
}
