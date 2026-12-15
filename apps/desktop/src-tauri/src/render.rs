//! How the webview renders: on the GPU, on the CPU, or not known. The
//! frontend reduces its effects on the CPU path, and brings view transitions
//! back on Linux only when WebKit reports its DMA-BUF renderer in use: without
//! it, WebKitGTK 2.50 and 2.52 crash on one (#124).
//!
//! On Linux the answer comes from WebKit itself: a hidden webview loads
//! webkit://gpu, the page WebKitGTK serves about its own rendering, and we
//! read the JSON it embeds for its "Copy to clipboard" button. Only when that
//! fails do guesses from the environment stand in, and those never bring
//! view transitions back.

use serde::Serialize;
use serde_json::Value;
use std::sync::{Arc, Condvar, Mutex};
use std::time::Duration;

#[derive(Serialize, Clone, Copy, Debug, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum Gpu {
    Hardware,
    Software,
    Unknown,
}

#[derive(Serialize, Clone, Copy, Debug, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum Source {
    /// webkit://gpu.
    Webkit,
    /// Environment variables and devices, without WebKit's word.
    Heuristic,
    /// A platform whose webview always composites on the GPU (macOS).
    Platform,
}

#[derive(Serialize, Clone, Debug, PartialEq, Eq)]
pub struct RenderInfo {
    pub gpu: Gpu,
    pub source: Source,
    pub view_transitions: bool,
    /// What led there, most telling first.
    pub reasons: Vec<String>,
}

/// The rows of webkit://gpu that matter here.
#[derive(Debug, Default, PartialEq, Eq)]
pub struct WebkitGpu {
    pub version: Option<String>,
    /// "always" or "never": never means no accelerated compositing at all.
    pub policy: Option<String>,
    /// "DMABuf (Supported buffers: …)" when the DMA-BUF renderer is in use.
    pub renderer: Option<String>,
    /// The web process's GL renderer, e.g. "llvmpipe (LLVM 22.1.2, 128 bits)".
    pub gl_renderer: Option<String>,
}

/// Reads the JSON webkit://gpu embeds (`JSON.stringify({...}, null, 4)`).
pub fn parse_gpu_page(html: &str) -> Option<WebkitGpu> {
    let start = html.find("JSON.stringify(")? + "JSON.stringify(".len();
    let json: Value = serde_json::Deserializer::from_str(&html[start..])
        .into_iter()
        .next()?
        .ok()?;
    let row = |section: &str, key: &str| json.get(section)?.get(key)?.as_str().map(str::to_string);
    let accel = "Hardware Acceleration Information";
    let gpu = WebkitGpu {
        version: row("Version Information", "WebKit version"),
        policy: row(accel, "Policy"),
        renderer: row(accel, "Renderer"),
        gl_renderer: row(
            "Hardware Acceleration Information (Render process)",
            "GL_RENDERER",
        ),
    };
    (gpu.policy.is_some() || gpu.renderer.is_some()).then_some(gpu)
}

/// Mesa's and Google's CPU rasterizers, as GL_RENDERER names them.
fn software_gl(renderer: &str) -> bool {
    let r = renderer.to_ascii_lowercase();
    [
        "llvmpipe",
        "softpipe",
        "swrast",
        "swiftshader",
        "software rasterizer",
    ]
    .iter()
    .any(|s| r.contains(s))
}

/// What the environment says, for when WebKit can't be asked.
#[derive(Debug, Default, Clone)]
pub struct Hints {
    pub disable_dmabuf: bool,
    pub disable_compositing: bool,
    pub nvidia_proprietary: bool,
    /// Some(false): /dev/dri has no render node, so no GPU to render with.
    pub render_node: Option<bool>,
}

impl Hints {
    pub fn from_system() -> Self {
        let set = |k: &str| std::env::var(k).is_ok_and(|v| !v.is_empty() && v != "0");
        let render_node = std::fs::read_dir("/dev/dri").ok().map(|d| {
            d.flatten()
                .any(|e| e.file_name().to_string_lossy().starts_with("renderD"))
        });
        Hints {
            disable_dmabuf: set("WEBKIT_DISABLE_DMABUF_RENDERER"),
            disable_compositing: set("WEBKIT_DISABLE_COMPOSITING_MODE"),
            nvidia_proprietary: std::path::Path::new("/proc/driver/nvidia/version").exists(),
            render_node,
        }
    }

    fn reasons(&self) -> Vec<String> {
        let mut r = Vec::new();
        if self.disable_compositing {
            r.push("WEBKIT_DISABLE_COMPOSITING_MODE is set".into());
        }
        if self.disable_dmabuf {
            r.push("WEBKIT_DISABLE_DMABUF_RENDERER is set".into());
        }
        if self.render_node == Some(false) {
            r.push("No GPU render node under /dev/dri".into());
        }
        if self.nvidia_proprietary {
            r.push("NVIDIA's proprietary driver is loaded".into());
        }
        r
    }
}

/// Decides from WebKit's report when there is one, else from the hints.
/// View transitions come back only on WebKit's word that the DMA-BUF renderer is in use.
pub fn decide(webkit: Option<&WebkitGpu>, hints: &Hints) -> RenderInfo {
    let mut reasons = Vec::new();
    let Some(w) = webkit else {
        let strong = hints.disable_compositing || hints.disable_dmabuf || hints.render_node == Some(false);
        return RenderInfo {
            gpu: if strong { Gpu::Software } else { Gpu::Unknown },
            source: Source::Heuristic,
            view_transitions: false,
            reasons: hints.reasons(),
        };
    };
    let dmabuf = w.policy.as_deref() == Some("always")
        && w.renderer.as_deref().is_some_and(|r| r.starts_with("DMABuf"));
    let gpu = if w.policy.as_deref() == Some("never") {
        reasons.push("WebKit: hardware acceleration off".into());
        Gpu::Software
    } else if !dmabuf {
        Gpu::Unknown
    } else {
        match w.gl_renderer.as_deref() {
            Some(gl) if software_gl(gl) => {
                reasons.push(format!("WebKit composites with a software GL ({gl})"));
                Gpu::Software
            }
            Some(gl) => {
                reasons.push(format!("WebKit renders with {gl}"));
                Gpu::Hardware
            }
            None => Gpu::Unknown,
        }
    };
    reasons.extend(hints.reasons());
    RenderInfo {
        gpu,
        source: Source::Webkit,
        view_transitions: dmabuf,
        reasons,
    }
}

/// The answer, once the probe has one.
#[derive(Default, Clone)]
pub struct Render(Arc<(Mutex<Option<RenderInfo>>, Condvar)>);

impl Render {
    pub fn set(&self, info: RenderInfo) {
        let (lock, cv) = &*self.0;
        if let Ok(mut slot) = lock.lock()
            && slot.is_none()
        {
            *slot = Some(info);
            cv.notify_all();
        }
    }

    pub fn is_set(&self) -> bool {
        self.0.0.lock().is_ok_and(|s| s.is_some())
    }

    fn wait(&self, timeout: Duration) -> Option<RenderInfo> {
        let (lock, cv) = &*self.0;
        let guard = lock.lock().ok()?;
        let (guard, _) = cv.wait_timeout_while(guard, timeout, |s| s.is_none()).ok()?;
        guard.clone()
    }
}

/// How long the frontend waits for webkit://gpu before guessing.
#[cfg(target_os = "linux")]
const PROBE_TIMEOUT: Duration = Duration::from_secs(5);

/// Loads webkit://gpu in a hidden window and records what it says.
#[cfg(target_os = "linux")]
pub fn start_probe(app: &tauri::AppHandle) {
    use tauri::webview::PageLoadEvent;
    use tauri::{Manager, WebviewUrl, WebviewWindowBuilder};
    const LABEL: &str = "gpu-probe";

    let render = app.state::<Render>().inner().clone();
    let hints = Hints::from_system();
    let fallback = {
        let (render, hints, app) = (render.clone(), hints.clone(), app.clone());
        move || {
            render.set(decide(None, &hints));
            if let Some(w) = app.get_webview_window(LABEL) {
                let _ = w.destroy();
            }
        }
    };
    let Ok(url) = "webkit://gpu".parse() else {
        return fallback();
    };
    let built = WebviewWindowBuilder::new(app, LABEL, WebviewUrl::External(url))
        .visible(false)
        .focused(false)
        .skip_taskbar(true)
        .on_page_load(move |w, p| {
            if p.event() != PageLoadEvent::Finished {
                return;
            }
            let (render, hints, w2) = (render.clone(), hints.clone(), w.clone());
            let _ = w.eval_with_callback("document.documentElement.outerHTML", move |json| {
                let html = serde_json::from_str::<String>(&json).unwrap_or_default();
                render.set(decide(parse_gpu_page(&html).as_ref(), &hints));
                let _ = w2.destroy();
            });
        })
        .build();
    if built.is_err() {
        return fallback();
    }
    let app = app.clone();
    std::thread::spawn(move || {
        std::thread::sleep(PROBE_TIMEOUT);
        if !app.state::<Render>().is_set() {
            let _ = app.run_on_main_thread(fallback);
        }
    });
}

/// How the webview renders. On Linux it waits for the probe (a moment after
/// launch); elsewhere the answer is the platform's.
#[tauri::command]
pub async fn render_info(render: tauri::State<'_, Render>) -> Result<RenderInfo, String> {
    if !cfg!(target_os = "linux") {
        return Ok(RenderInfo {
            gpu: Gpu::Hardware,
            source: Source::Platform,
            view_transitions: true,
            reasons: Vec::new(),
        });
    }
    let render = render.inner().clone();
    let waited = tauri::async_runtime::spawn_blocking(move || render.wait(Duration::from_secs(8)))
        .await
        .map_err(|e| e.to_string())?;
    Ok(waited.unwrap_or_else(|| decide(None, &Hints::from_system())))
}

#[cfg(test)]
mod tests {
    use super::*;

    const LLVMPIPE: &str = include_str!("../tests/fixtures/webkit-gpu-llvmpipe.html");
    const NO_DMABUF: &str = include_str!("../tests/fixtures/webkit-gpu-no-dmabuf.html");

    fn page(policy: &str, renderer: Option<&str>, gl: Option<&str>) -> WebkitGpu {
        WebkitGpu {
            version: Some("WebKitGTK 2.52.6".into()),
            policy: Some(policy.into()),
            renderer: renderer.map(Into::into),
            gl_renderer: gl.map(Into::into),
        }
    }

    #[test]
    fn reads_webkitgtk_2_52_with_dmabuf_on_llvmpipe() {
        let w = parse_gpu_page(LLVMPIPE).unwrap();
        assert_eq!(
            w,
            WebkitGpu {
                version: Some("WebKitGTK 2.52.6 (tarball)".into()),
                policy: Some("always".into()),
                renderer: Some("DMABuf (Supported buffers: Shared Memory)".into()),
                gl_renderer: Some("llvmpipe (LLVM 22.1.2, 128 bits)".into()),
            }
        );
        let info = decide(Some(&w), &Hints::default());
        assert_eq!(info.gpu, Gpu::Software);
        assert_eq!(info.source, Source::Webkit);
        assert!(
            info.view_transitions,
            "the DMA-BUF renderer is in use, on llvmpipe or not"
        );
    }

    #[test]
    fn reads_webkitgtk_2_52_without_dmabuf() {
        let w = parse_gpu_page(NO_DMABUF).unwrap();
        assert_eq!(w.policy.as_deref(), Some("never"));
        assert_eq!(w.renderer, None);
        let hints = Hints {
            disable_dmabuf: true,
            ..Hints::default()
        };
        let info = decide(Some(&w), &hints);
        assert_eq!(info.gpu, Gpu::Software);
        assert!(!info.view_transitions);
        assert_eq!(
            info.reasons,
            [
                "WebKit: hardware acceleration off",
                "WEBKIT_DISABLE_DMABUF_RENDERER is set"
            ]
        );
    }

    #[test]
    fn a_real_gpu_keeps_everything() {
        let w = page(
            "always",
            Some("DMABuf (Supported buffers: Hardware, Shared Memory)"),
            Some("Mesa Intel(R) UHD Graphics 620 (KBL GT2)"),
        );
        let info = decide(Some(&w), &Hints::default());
        assert_eq!(info.gpu, Gpu::Hardware);
        assert!(info.view_transitions);
    }

    #[test]
    fn dmabuf_without_a_gl_renderer_is_unknown_but_safe_for_transitions() {
        let info = decide(Some(&page("always", Some("DMABuf"), None)), &Hints::default());
        assert_eq!(info.gpu, Gpu::Unknown);
        assert!(info.view_transitions);
    }

    #[test]
    fn transitions_need_the_dmabuf_renderer() {
        for w in [
            page("always", None, Some("NVIDIA GeForce RTX 3080")),
            page("always", Some("Shared Memory"), Some("NVIDIA GeForce RTX 3080")),
            page("never", Some("DMABuf"), None),
        ] {
            assert!(!decide(Some(&w), &Hints::default()).view_transitions, "{w:?}");
        }
    }

    #[test]
    fn pages_without_the_json_give_nothing() {
        assert_eq!(parse_gpu_page(""), None);
        assert_eq!(parse_gpu_page("<html><body>Not found</body></html>"), None);
        assert_eq!(parse_gpu_page("JSON.stringify({broken"), None);
        assert_eq!(
            parse_gpu_page(r#"JSON.stringify({"Version Information":{}}, null, 4)"#),
            None
        );
    }

    #[test]
    fn software_gl_names() {
        for gl in [
            "llvmpipe (LLVM 17.0.6, 256 bits)",
            "softpipe",
            "Mesa swrast",
            "Google SwiftShader",
        ] {
            assert!(software_gl(gl), "{gl}");
        }
        for gl in [
            "NVIDIA GeForce RTX 3080/PCIe/SSE2",
            "AMD Radeon RX 6800 (radeonsi, navi21)",
        ] {
            assert!(!software_gl(gl), "{gl}");
        }
    }

    #[test]
    fn guesses_never_bring_transitions_back() {
        let none = decide(None, &Hints::default());
        assert_eq!(
            (none.gpu, none.source, none.view_transitions),
            (Gpu::Unknown, Source::Heuristic, false)
        );

        let nvidia = Hints {
            nvidia_proprietary: true,
            render_node: Some(true),
            ..Hints::default()
        };
        let info = decide(None, &nvidia);
        assert_eq!(info.gpu, Gpu::Unknown, "NVIDIA alone is left to the frame probe");
        assert_eq!(info.reasons, ["NVIDIA's proprietary driver is loaded"]);

        for strong in [
            Hints {
                disable_dmabuf: true,
                ..Hints::default()
            },
            Hints {
                disable_compositing: true,
                ..Hints::default()
            },
            Hints {
                render_node: Some(false),
                ..Hints::default()
            },
        ] {
            let info = decide(None, &strong);
            assert_eq!(info.gpu, Gpu::Software, "{strong:?}");
            assert!(!info.view_transitions);
        }
    }

    #[test]
    fn waits_for_the_probe() {
        let r = Render::default();
        assert_eq!(r.wait(Duration::from_millis(10)), None);
        let r2 = r.clone();
        std::thread::spawn(move || r2.set(decide(None, &Hints::default())));
        assert_eq!(r.wait(Duration::from_secs(5)).map(|i| i.gpu), Some(Gpu::Unknown));
        r.set(decide(
            Some(&page("always", Some("DMABuf"), Some("x"))),
            &Hints::default(),
        ));
        assert_eq!(
            r.wait(Duration::ZERO).map(|i| i.gpu),
            Some(Gpu::Unknown),
            "the first answer stays"
        );
    }
}
