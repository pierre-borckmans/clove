use crate::theme::{self, BOTTLE, SAGE};
use ratatui::Frame;
use ratatui::crossterm::event::{Event, KeyCode, KeyEventKind, KeyModifiers, MouseEventKind};
use ratatui::style::Color;

const FLOWER: &str = "        ⢀⣠⠤⠖  ⢀⡆⢄  ⠲⠤⣄⡀
     ⢀⠴⠚⠁    ⢀⣾⣧⢐⢵⡄   ⠈⠓⠦⡀
    ⠒⠁       ⣾⣿⣿⢐⢕⢽⡆     ⠈⠒
   ⢠⢤⢤⢴⢶⣤⣄   ⣿⣿⣿⢐⢕⣽⠇     ⢀⣀⣀⡀
  ⠘⢶⣦⣥⣑⠕⢕⢝⢷⡀ ⠹⣿⡇⢔⠵⠋ ⢀⣴⣾⣿⣿⣿⠟⢉⡌
⢠   ⠻⣿⣿⣷⣦⣑⢕⠇ ⢀⡠⠤⢄⡀ ⢠⣿⣿⠿⢛⢉⢔⢕⡽  ⡄
⡇    ⠈⠛⠿⠿⠿⠗⢀⠞⣡⣶⠶⣶⠌⠳⡈⠐⢔⣕⣕⣵⣵⠟   ⢸
⡇     ⣀⣀⡀  ⢸ ⣿⡁⠰⠆  ⡇  ⠈⠉⠉     ⢸
⡇   ⣴⢟⢟⢝⢝⠕⠄⡈⢦⡙⠿⠶⠿⢂⡴⠁⢴⣶⣶⣶⣤⡀    ⢸
⠘  ⣞⢕⠕⣁⣥⣶⣿⣿⠃ ⠈⠑⠒⠊⠁ ⢰⢕⢍⠻⢿⣿⣿⣦   ⠃
  ⡘⣁⣴⣿⣿⣿⡿⠟⠁ ⣠⢖⠕⢸⣿⣆ ⠈⢷⣕⢕⢔⢍⢛⠻⠷⡄
  ⠈⠉⠉⠁     ⢰⣟⢕⠅⣿⣿⣿   ⠙⠛⠷⠗⠓⠓⠃
    ⠤⡀     ⠸⣗⢕⠅⣿⣿⡿       ⢀⠤
     ⠈⠲⢤⡀   ⠘⢗⠅⢻⡿⠁    ⢀⡤⠖⠁
        ⠈⠙⠒⠦  ⠑⠸⠁  ⠴⠒⠋⠁";

const NAME: &str = r#"        88
 .d888  88  .d88b.  88   88  .d88b.
d8'     88 d8'  '8b 88   88 d8'  '8b
88      88 88    88 '8b d8' 88888888
Y8.     88 Y8.  .8P  '888'  Y8.
 'Y888  88  'Y88P'    '8'    'Y888P"#;

const SPROUT: &str = " ⢤⢤⢤⢴⢶⣤⣄        ⢀⣀⣀⣀
⠘⢶⣦⣥⣑⠕⢕⢝⢷⡀ ⢀⣴⣾⣿⣿⣿⠟⢉⡌
  ⠻⣿⣿⣷⣦⣑⢕⠇ ⠸⣿⠿⢛⢉⢔⢕⡽
    ⠈⠛⠿⠿⠿⠗⣦⠐⢔⣕⣕⣵⣵⠟
          ⣿";

pub struct Splash {
    until: u64,
}

impl Splash {
    pub fn new() -> Self {
        let until = std::env::var("CLOVE_SPLASH_MS")
            .ok()
            .and_then(|s| s.parse().ok())
            .unwrap_or(1150);
        Self { until }
    }

    pub fn draw(&mut self, frame: &mut Frame, ms: u64) -> Option<u64> {
        if ms >= self.until || !crate::ui::fits(frame.area()) {
            self.until = 0;
            return None;
        }
        paint(frame, ms);
        let tick = if ms < 850 { 40 } else { 250 };
        Some(tick.min(self.until - ms))
    }

    pub fn consume(&mut self, event: &Event) -> bool {
        if self.until == 0 {
            return false;
        }
        let consume = match event {
            Event::Key(k) if k.kind != KeyEventKind::Release => {
                k.modifiers == KeyModifiers::NONE
                    && matches!(k.code, KeyCode::Enter | KeyCode::Char(' ') | KeyCode::Esc)
            }
            Event::Mouse(m) if matches!(m.kind, MouseEventKind::Down(_)) => true,
            Event::Paste(_) => false,
            _ => return false,
        };
        self.until = 0;
        consume
    }
}

fn paint(frame: &mut Frame, ms: u64) {
    let area = frame.area();
    let full = area.height >= 22;
    let (flower, radius) = if full { (FLOWER, 15) } else { (SPROUT, 10) };
    let height = flower.lines().count() as u16;
    let gap = if area.height >= 26 { 2 } else { 1 };
    let top = (area.height - height - gap - 6) / 2;
    let cx = area.width / 2;
    let cy = top + height / 2;
    let (root, tip, gold, flash) = if theme::light_background() {
        (
            (66, 143, 99),
            Color::Rgb(24, 105, 74),
            Color::Rgb(173, 104, 13),
            Color::Rgb(12, 72, 53),
        )
    } else {
        (
            (63, 149, 100),
            Color::Rgb(193, 244, 154),
            Color::Rgb(255, 213, 106),
            Color::Rgb(232, 255, 194),
        )
    };

    let buf = frame.buffer_mut();
    for (y, line) in flower.lines().enumerate() {
        for (x, ch) in line.chars().enumerate() {
            if ch == ' ' {
                continue;
            }
            let x = cx - radius + x as u16;
            let y = top + y as u16;
            let dx = x.abs_diff(cx);
            let dy = y.abs_diff(cy);
            let distance = f32::from(dx).hypot(f32::from(2 * dy));
            let age = ms as i64 - (distance * 20.0) as i64;
            let seed = full && distance <= 4.5;
            if age < 0 && !seed {
                continue;
            }
            let color = if seed {
                gold
            } else if age < 90 {
                flash
            } else if full && (dx == 15 || (dy >= 5 && dx >= 5) || (dy == 7 && dx >= 4)) {
                SAGE
            } else {
                theme::mix(root, tip, (distance / f32::from(radius)).powi(2))
            };
            buf[(x, y)].set_char(ch).set_fg(color);
        }
    }

    for (dx, dy, ch) in [
        (21i16, -4, '✦'),
        (-21, 4, '✦'),
        (-16, -6, '·'),
        (16, 6, '·'),
        (19, 1, '·'),
        (-19, -1, '·'),
        (-25, 1, '·'),
        (25, -1, '·'),
    ] {
        if full && ms >= 160 + dx.unsigned_abs() as u64 * 10 {
            let cell = &mut buf[(cx.saturating_add_signed(dx), cy.saturating_add_signed(dy))];
            cell.set_char(ch).set_fg(if ch == '✦' { gold } else { SAGE });
        }
    }

    for (y, line) in NAME.lines().enumerate() {
        for (x, ch) in line.char_indices() {
            if ch == ' ' {
                continue;
            }
            let age = ms as i64 - 200 - x as i64 * 14;
            let color = if age < 0 {
                BOTTLE
            } else if age < 140 {
                flash
            } else {
                theme::mix(root, tip, 1.0 - y as f32 * 0.18)
            };
            buf[(cx - 18 + x as u16, top + height + gap + y as u16)]
                .set_char(ch)
                .set_style(theme::bold().fg(color));
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use ratatui::Terminal;
    use ratatui::backend::TestBackend;
    use ratatui::crossterm::event::KeyEvent;

    #[test]
    fn flower_opens_from_seed_then_yields_to_workspace() {
        let mut term = Terminal::new(TestBackend::new(80, 24)).unwrap();
        let mut splash = Splash { until: 1150 };
        let mut render = |ms| {
            let mut next = None;
            let frame = term.draw(|f| next = splash.draw(f, ms)).unwrap();
            (next, frame.buffer.clone())
        };
        let (next, first) = render(0);
        assert_eq!(next, Some(40));
        assert_eq!(first[(40, 8)].symbol(), "⠰");
        assert_eq!(first[(40, 1)].symbol(), " ");
        let (next, open) = render(1140);
        assert_eq!(next, Some(10));
        assert_eq!(open[(40, 1)].symbol(), "⡆");
        assert_eq!(open[(40, 15)].symbol(), "⠸");
        assert_eq!(render(1150).0, None);
    }

    #[test]
    fn compact_sprout_and_small_terminal_fallback() {
        let mut term = Terminal::new(TestBackend::new(60, 14)).unwrap();
        let mut splash = Splash { until: 1150 };
        let frame = term.draw(|f| assert!(splash.draw(f, 800).is_some())).unwrap();
        assert_eq!(frame.buffer[(30, 5)].symbol(), "⣿");
        for (w, h) in [(59, 24), (80, 13)] {
            let mut term = Terminal::new(TestBackend::new(w, h)).unwrap();
            let mut splash = Splash { until: 1150 };
            term.draw(|f| assert!(splash.draw(f, 0).is_none())).unwrap();
        }
    }

    #[test]
    fn skip_is_consumed_but_shortcuts_go_straight_through() {
        let key = |code| Event::Key(KeyEvent::from(code));
        let space = key(KeyCode::Char(' '));
        let mut splash = Splash { until: 1150 };
        assert!(!splash.consume(&Event::Resize(80, 30)));
        assert!(splash.consume(&space));
        assert!(!splash.consume(&space));
        let mut splash = Splash { until: 1150 };
        assert!(!splash.consume(&key(KeyCode::Char('n'))));
        assert_eq!(splash.until, 0);
    }
}
