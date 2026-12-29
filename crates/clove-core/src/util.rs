use anyhow::{Context, Result, bail};
use std::ffi::CString;
use std::os::unix::ffi::OsStrExt;
use std::path::{Path, PathBuf};
use std::process::{Command, Output};

/// Copy-on-write clone of a single file (or directory) with `clonefile(2)`.
/// O(1) for a file, which is the whole point: an image clone costs one syscall.
#[cfg(target_os = "macos")]
pub(crate) fn clonefile(src: &Path, dst: &Path) -> Result<()> {
    let s = CString::new(src.as_os_str().as_bytes())?;
    let d = CString::new(dst.as_os_str().as_bytes())?;
    // SAFETY: both pointers are valid NUL-terminated strings for the call.
    let rc = unsafe { libc::clonefile(s.as_ptr(), d.as_ptr(), 0) };
    if rc != 0 {
        let err = std::io::Error::last_os_error();
        bail!(
            "clonefile {} -> {}: {err} (both paths must be on the same APFS volume)",
            src.display(),
            dst.display()
        );
    }
    Ok(())
}

/// AppImage runtime environment variables that must not leak into external
/// child processes (or a newly relaunched AppImage). `APPIMAGE_EXTRACT_AND_RUN`
/// is intentionally preserved for hosts without FUSE 2.
const APPIMAGE_SCRUB_ENVS: &[&str] = &[
    "APPIMAGE",
    "APPDIR",
    "OWD",
    "LD_LIBRARY_PATH",
    "LD_PRELOAD",
    "GIO_MODULE_DIR",
    "GDK_PIXBUF_MODULE_FILE",
    "GTK_PATH",
];

/// Strips AppImage runtime variables from `cmd` when this process is running
/// inside an AppImage. No-op otherwise.
pub fn scrub_appimage_env(cmd: &mut Command) -> &mut Command {
    if std::env::var_os("APPIMAGE").is_some() {
        for v in APPIMAGE_SCRUB_ENVS {
            cmd.env_remove(v);
        }
    }
    cmd
}

/// `Command::new` for every external program clove runs. Inside the Linux
/// AppImage the runtime points `LD_LIBRARY_PATH` at the bundled libraries,
/// and system tools (`gh`, `/usr/bin/env`, git hooks) break on them, so this
/// drops those variables. `clippy.toml` forbids `Command::new` elsewhere.
#[allow(clippy::disallowed_methods)]
pub fn command(program: impl AsRef<std::ffi::OsStr>) -> Command {
    let mut cmd = Command::new(program);
    scrub_appimage_env(&mut cmd);
    cmd
}

/// Runs a command and returns trimmed stdout, failing with stderr on non-zero exit.
pub(crate) fn run(cmd: &mut Command) -> Result<String> {
    let out = output(cmd)?;
    Ok(String::from_utf8_lossy(&out.stdout).trim().to_string())
}

pub fn output(cmd: &mut Command) -> Result<Output> {
    scrub_appimage_env(cmd);
    let desc = describe(cmd);
    let out = cmd.output().with_context(|| format!("running {desc}"))?;
    checked(&desc, out)
}

/// `out`, or an error carrying its stderr (else stdout) when it failed.
fn checked(desc: &str, out: Output) -> Result<Output> {
    if !out.status.success() {
        let stderr = String::from_utf8_lossy(&out.stderr);
        let stdout = String::from_utf8_lossy(&out.stdout);
        let msg = if stderr.trim().is_empty() {
            stdout.trim().to_string()
        } else {
            stderr.trim().to_string()
        };
        bail!("{desc} failed ({}): {msg}", out.status);
    }
    Ok(out)
}

/// What [`output_watched`] does while its command runs.
#[derive(Default)]
pub(crate) struct Watch<'a> {
    /// Polled while waiting. When it turns true the command's process group
    /// is stopped (see [`stop_group`]) and the error is a cancel refusal.
    pub cancel: Option<&'a dyn Fn() -> bool>,
    /// Called once when the command is still running after this long.
    pub slow: Option<(std::time::Duration, &'a dyn Fn())>,
}

/// How long a cancelled command's process group gets after SIGTERM before SIGKILL.
pub(crate) const KILL_GRACE: std::time::Duration = std::time::Duration::from_secs(3);

/// [`output`] for a command that may run a git hook, or anything else that
/// can leave a process behind. Output goes to files, not pipes, and only the
/// command's own exit is waited for: a daemon or `cmd &` the hook started
/// keeps the inherited descriptors open, and reading a pipe to its end would
/// wait for that process too. The command gets its own process group, so a
/// cancel stops all of it, and stdin is closed.
pub(crate) fn output_watched(cmd: &mut Command, watch: Watch<'_>) -> Result<Output> {
    use std::io::{Read, Seek};
    use std::os::unix::process::CommandExt;
    use std::process::Stdio;
    use std::time::{Duration, Instant};
    scrub_appimage_env(cmd);
    let desc = describe(cmd);
    let cancelled = || watch.cancel.is_some_and(|c| c());
    if cancelled() {
        return Err(crate::error::Refusal::Cancelled {
            why: format!("{desc} cancelled"),
        }
        .into());
    }
    let mut out = tempfile::tempfile()?;
    let mut err = tempfile::tempfile()?;
    let mut child = cmd
        .process_group(0)
        .stdin(Stdio::null())
        .stdout(Stdio::from(out.try_clone()?))
        .stderr(Stdio::from(err.try_clone()?))
        .spawn()
        .with_context(|| format!("running {desc}"))?;
    let start = Instant::now();
    let mut slow = watch.slow;
    let mut wait = Duration::from_millis(5);
    let status = loop {
        if let Some(st) = child.try_wait()? {
            break st;
        }
        if cancelled() {
            stop_group(&mut child, KILL_GRACE);
            return Err(crate::error::Refusal::Cancelled {
                why: format!("{desc} cancelled"),
            }
            .into());
        }
        if let Some((after, f)) = slow
            && start.elapsed() >= after
        {
            f();
            slow = None;
        }
        std::thread::sleep(wait);
        wait = (wait * 2).min(Duration::from_millis(100));
    };
    let read = |f: &mut std::fs::File| -> Result<Vec<u8>> {
        let mut buf = vec![];
        f.seek(std::io::SeekFrom::Start(0))?;
        f.read_to_end(&mut buf)?;
        Ok(buf)
    };
    let out = Output {
        status,
        stdout: read(&mut out)?,
        stderr: read(&mut err)?,
    };
    checked(&desc, out)
}

/// SIGTERM to the child's process group (it must lead one), then SIGKILL
/// once `grace` is up or the whole group is gone, then reaps the child.
pub(crate) fn stop_group(child: &mut std::process::Child, grace: std::time::Duration) {
    let pgid = child.id() as libc::pid_t;
    // SAFETY: the group is the child's own (process_group(0)); not reaped yet.
    unsafe { libc::killpg(pgid, libc::SIGTERM) };
    let start = std::time::Instant::now();
    while start.elapsed() < grace {
        // SAFETY: signal 0 only checks that the group has members.
        if matches!(child.try_wait(), Ok(Some(_))) && unsafe { libc::killpg(pgid, 0) } != 0 {
            break;
        }
        std::thread::sleep(std::time::Duration::from_millis(50));
    }
    // Children that outlived their parent, or a parent ignoring SIGTERM.
    unsafe { libc::killpg(pgid, libc::SIGKILL) };
    let _ = child.wait();
}

/// How long a pipe stays read after the command that wrote it exited.
pub(crate) const PIPE_GRACE: std::time::Duration = std::time::Duration::from_millis(300);

/// Reads `src` into `f` until its end, or until `stop` is set: a process the
/// command left behind (a daemon a hook started) can hold the pipe open
/// forever. Polls, so `stop` is seen within 50 ms.
pub(crate) fn pump(
    mut src: impl std::io::Read + std::os::fd::AsRawFd,
    stop: &std::sync::atomic::AtomicBool,
    mut f: impl FnMut(&[u8]),
) {
    let mut buf = [0u8; 8192];
    while !stop.load(std::sync::atomic::Ordering::SeqCst) {
        let mut p = libc::pollfd {
            fd: src.as_raw_fd(),
            events: libc::POLLIN,
            revents: 0,
        };
        // SAFETY: one valid pollfd for the duration of the call.
        let n = unsafe { libc::poll(&mut p, 1, 50) };
        if n == 0 || (n < 0 && std::io::Error::last_os_error().kind() == std::io::ErrorKind::Interrupted) {
            continue;
        }
        if n < 0 {
            return;
        }
        match src.read(&mut buf) {
            Ok(0) => return,
            Ok(k) => f(&buf[..k]),
            Err(e) if e.kind() == std::io::ErrorKind::Interrupted => {}
            Err(_) => return,
        }
    }
}

/// Waits up to [`PIPE_GRACE`] for `readers` to reach the end of their pipes,
/// then tells them to stop.
pub(crate) fn finish_pumps<T>(
    readers: &[std::thread::ScopedJoinHandle<'_, T>],
    stop: &std::sync::atomic::AtomicBool,
) {
    let until = std::time::Instant::now() + PIPE_GRACE;
    while std::time::Instant::now() < until && !readers.iter().all(|h| h.is_finished()) {
        std::thread::sleep(std::time::Duration::from_millis(5));
    }
    stop.store(true, std::sync::atomic::Ordering::SeqCst);
}

/// A command that outlived its deadline and was stopped.
#[derive(Debug)]
pub struct TimedOut {
    pub command: String,
    pub after: std::time::Duration,
    /// What to do about it, after the facts.
    pub hint: Option<String>,
}

impl std::fmt::Display for TimedOut {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        write!(
            f,
            "`{}` did not finish within {}s and was stopped",
            self.command,
            self.after.as_secs_f64().ceil() as u64
        )?;
        match &self.hint {
            Some(h) => write!(f, ". {h}"),
            None => Ok(()),
        }
    }
}

impl std::error::Error for TimedOut {}

/// True when `e` or an error under it is a [`TimedOut`].
pub fn timed_out(e: &anyhow::Error) -> bool {
    e.chain().any(|c| c.is::<TimedOut>())
}

/// [`output`] with a deadline. Past `limit` the command is stopped (see
/// [`stop_child`]) and the error is a [`TimedOut`].
pub(crate) fn output_within(cmd: &mut Command, limit: std::time::Duration) -> Result<Output> {
    use std::process::Stdio;
    use std::sync::atomic::AtomicBool;
    use std::time::{Duration, Instant};
    scrub_appimage_env(cmd);
    let desc = describe(cmd);
    let mut child = cmd
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .with_context(|| format!("running {desc}"))?;
    let (stdout, stderr) = (child.stdout.take(), child.stderr.take());
    let stop = AtomicBool::new(false);
    let deadline = Instant::now() + limit;
    // Read both pipes while waiting: a full pipe would stall the child.
    let (status, stdout, stderr) = std::thread::scope(|s| -> Result<_> {
        let stop = &stop;
        let drain = |p: Option<std::fs::File>| {
            s.spawn(move || {
                let mut buf = vec![];
                if let Some(p) = p {
                    pump(p, stop, |b| buf.extend_from_slice(b));
                }
                buf
            })
        };
        let readers = [
            drain(stdout.map(|p| std::os::fd::OwnedFd::from(p).into())),
            drain(stderr.map(|p| std::os::fd::OwnedFd::from(p).into())),
        ];
        let mut wait = Duration::from_millis(5);
        let status = loop {
            match child.try_wait() {
                Ok(Some(st)) => break st,
                Ok(None) => {}
                Err(e) => {
                    stop.store(true, std::sync::atomic::Ordering::SeqCst);
                    return Err(e.into());
                }
            }
            if Instant::now() >= deadline {
                stop.store(true, std::sync::atomic::Ordering::SeqCst);
                stop_child(&mut child);
                return Err(TimedOut {
                    command: desc.clone(),
                    after: limit,
                    hint: None,
                }
                .into());
            }
            std::thread::sleep(wait.min(deadline.saturating_duration_since(Instant::now())));
            wait = (wait * 2).min(Duration::from_millis(100));
        };
        finish_pumps(&readers, stop);
        let [o, e] = readers.map(|h| h.join().unwrap_or_default());
        Ok((status, o, e))
    })?;
    checked(
        &desc,
        Output {
            status,
            stdout,
            stderr,
        },
    )
}

/// SIGTERM (git removes its lock files on it), then SIGKILL after two
/// seconds, then reaps it. Only the child: it stays in clove's process group
/// so a Ctrl-C still reaches it. What it started (git's remote helper) ends
/// when its pipes to the child close.
fn stop_child(child: &mut std::process::Child) {
    // SAFETY: kill(2) on our own child, not reaped yet, so its pid is ours.
    unsafe { libc::kill(child.id() as libc::pid_t, libc::SIGTERM) };
    let until = std::time::Instant::now() + std::time::Duration::from_secs(2);
    while std::time::Instant::now() < until {
        if matches!(child.try_wait(), Ok(Some(_))) {
            return;
        }
        std::thread::sleep(std::time::Duration::from_millis(20));
    }
    let _ = child.kill();
    let _ = child.wait();
}

pub(crate) fn describe(cmd: &Command) -> String {
    let mut s = cmd.get_program().to_string_lossy().to_string();
    for a in cmd.get_args() {
        s.push(' ');
        s.push_str(&a.to_string_lossy());
    }
    s
}

/// `f` over `items` on up to `workers` threads, answers in `items`' order.
pub(crate) fn par_map<T: Sync, R: Send>(items: &[T], workers: usize, f: impl Fn(&T) -> R + Sync) -> Vec<R> {
    if items.len() < 2 || workers < 2 {
        return items.iter().map(f).collect();
    }
    let next = std::sync::atomic::AtomicUsize::new(0);
    let mut out: Vec<(usize, R)> = std::thread::scope(|s| {
        let handles: Vec<_> = (0..workers.min(items.len()))
            .map(|_| {
                s.spawn(|| {
                    let mut mine = vec![];
                    loop {
                        let i = next.fetch_add(1, std::sync::atomic::Ordering::Relaxed);
                        let Some(item) = items.get(i) else { break };
                        mine.push((i, f(item)));
                    }
                    mine
                })
            })
            .collect();
        handles
            .into_iter()
            .flat_map(|h| h.join().unwrap_or_else(|p| std::panic::resume_unwind(p)))
            .collect()
    });
    out.sort_by_key(|(i, _)| *i);
    out.into_iter().map(|(_, r)| r).collect()
}

pub fn which(bin: &str) -> Option<PathBuf> {
    let path = std::env::var_os("PATH")?;
    std::env::split_paths(&path)
        .map(|d| d.join(bin))
        .find(|p| p.is_file())
}

pub fn home() -> PathBuf {
    std::env::var_os("HOME")
        .map(PathBuf::from)
        .unwrap_or_else(|| PathBuf::from("/"))
}

/// `dir` as one path segment: relative to `~` (else to `/`), lowercased,
/// every run of other characters than `a-z0-9._` turned into `-`.
/// `~` itself is `home`, `/` is `root`.
pub(crate) fn path_slug(dir: &Path) -> String {
    let home = home();
    let rel = match dir.strip_prefix(&home) {
        Ok(r) if home != Path::new("/") => {
            if r.as_os_str().is_empty() {
                return "home".into();
            }
            r
        }
        _ => dir.strip_prefix("/").unwrap_or(dir),
    };
    let mut out = String::new();
    for c in rel.to_string_lossy().to_lowercase().chars() {
        if c.is_ascii_alphanumeric() || c == '.' || c == '_' {
            out.push(c);
        } else if !out.is_empty() && !out.ends_with('-') {
            out.push('-');
        }
    }
    let out = out.trim_end_matches('-');
    if out.is_empty() { "root".into() } else { out.into() }
}

/// Expands `~` and `{key}` placeholders.
pub(crate) fn expand(template: &str, vars: &[(&str, &str)]) -> PathBuf {
    let mut s = template.to_string();
    if let Some(rest) = s.strip_prefix("~/") {
        s = format!("{}/{rest}", home().display());
    }
    for (k, v) in vars {
        s = s.replace(&format!("{{{k}}}"), v);
    }
    PathBuf::from(s)
}

/// Allocated bytes on disk (what `du` reports), not the apparent size.
#[cfg(target_os = "macos")]
pub(crate) fn allocated_bytes(path: &Path) -> u64 {
    use std::os::unix::fs::MetadataExt;
    std::fs::metadata(path).map(|m| m.blocks() * 512).unwrap_or(0)
}

/// Bytes of `path` not shared with any clone: what deleting it would free.
/// Uses APFS's ATTR_CMNEXT_PRIVATESIZE; falls back to allocated size.
#[cfg(target_os = "macos")]
pub(crate) fn private_bytes(path: &Path) -> u64 {
    // The kernel walks every extent of the file for this, under a lock all
    // callers share: on a big image one call takes seconds of system time,
    // and concurrent calls only make each other slower. One at a time.
    static ONE: std::sync::Mutex<()> = std::sync::Mutex::new(());
    let _turn = ONE.lock().unwrap_or_else(|e| e.into_inner());
    private_bytes_now(path)
}

#[cfg(target_os = "macos")]
fn private_bytes_now(path: &Path) -> u64 {
    let Ok(c) = CString::new(path.as_os_str().as_bytes()) else {
        return 0;
    };
    // SAFETY: zeroed attrlist is valid; we set the fields getattrlist reads.
    let mut al: libc::attrlist = unsafe { std::mem::zeroed() };
    al.bitmapcount = libc::ATTR_BIT_MAP_COUNT;
    al.forkattr = libc::ATTR_CMNEXT_PRIVATESIZE;
    #[repr(C, packed(4))]
    struct Buf {
        len: u32,
        private: libc::off_t,
    }
    let mut buf = Buf { len: 0, private: 0 };
    // SAFETY: buf is large enough for the one attribute requested.
    let rc = unsafe {
        libc::getattrlist(
            c.as_ptr(),
            (&mut al as *mut libc::attrlist).cast(),
            (&mut buf as *mut Buf).cast(),
            std::mem::size_of::<Buf>(),
            libc::FSOPT_ATTR_CMN_EXTENDED,
        )
    };
    if rc != 0 {
        return allocated_bytes(path);
    }
    let private = buf.private;
    private.max(0) as u64
}

/// (free, total) bytes of the filesystem holding `path`, as an unprivileged
/// user can use them.
// statvfs field widths differ between macOS and Linux.
#[allow(clippy::useless_conversion)]
pub fn disk_space(path: &Path) -> Option<(u64, u64)> {
    let c = CString::new(path.as_os_str().as_bytes()).ok()?;
    // SAFETY: zeroed statvfs is valid; statvfs fills it.
    let mut st: libc::statvfs = unsafe { std::mem::zeroed() };
    // SAFETY: c is a valid C string and st a valid out pointer.
    if unsafe { libc::statvfs(c.as_ptr(), &mut st) } != 0 {
        return None;
    }
    let frsize = u64::from(st.f_frsize);
    Some((u64::from(st.f_bavail) * frsize, u64::from(st.f_blocks) * frsize))
}

pub(crate) fn random_hex(bytes: usize) -> Result<String> {
    use std::io::Read;
    let mut buf = vec![0u8; bytes];
    std::fs::File::open("/dev/urandom")?.read_exact(&mut buf)?;
    Ok(buf.iter().map(|b| format!("{b:02x}")).collect())
}

pub fn now_unix() -> u64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0)
}

/// An env var set to anything but empty or `0`.
pub(crate) fn env_flag(name: &str) -> bool {
    std::env::var_os(name).is_some_and(|v| !v.is_empty() && v != "0")
}

/// Replaces `path` so readers see the old or the new content, never a mix,
/// even with several clove processes writing it or after a crash. The parent
/// must exist. A new file gets mode 0o666 minus the umask; an existing one
/// keeps its permissions.
pub(crate) fn write_atomic(path: &Path, data: &[u8]) -> Result<()> {
    write_atomic_mode(path, data, 0o666)
}

/// [`write_atomic`], creating a new file with `mode` (minus the umask).
pub(crate) fn write_atomic_mode(path: &Path, data: &[u8], mode: u32) -> Result<()> {
    use std::io::{ErrorKind, Write};
    use std::os::unix::fs::OpenOptionsExt;
    use std::sync::atomic::{AtomicU64, Ordering};
    static NEXT: AtomicU64 = AtomicU64::new(0);
    let parent = match path.parent() {
        Some(p) if !p.as_os_str().is_empty() => p,
        _ => Path::new("."),
    };
    let (tmp, mut file) = loop {
        let n = NEXT.fetch_add(1, Ordering::Relaxed);
        let tmp = parent.join(format!(".clove-{}-{n}.tmp", std::process::id()));
        match std::fs::OpenOptions::new()
            .write(true)
            .create_new(true)
            .mode(mode)
            .open(&tmp)
        {
            Ok(file) => break (tmp, file),
            Err(e) if e.kind() == ErrorKind::AlreadyExists => continue,
            Err(e) => return Err(e).with_context(|| format!("create {}", tmp.display())),
        }
    };
    let result = (|| -> std::io::Result<()> {
        file.write_all(data)?;
        match std::fs::metadata(path) {
            Ok(meta) => file.set_permissions(meta.permissions())?,
            Err(e) if e.kind() == ErrorKind::NotFound => {}
            Err(e) => return Err(e),
        }
        file.sync_all()?;
        drop(file);
        std::fs::rename(&tmp, path)
    })();
    if result.is_err() {
        let _ = std::fs::remove_file(&tmp);
    }
    result.with_context(|| format!("write {}", path.display()))
}

/// Advisory exclusive lock on a file, released on drop.
pub struct FileLock(std::fs::File);

impl FileLock {
    pub fn acquire(path: &Path) -> Result<Self> {
        use std::os::fd::AsRawFd;
        let f = std::fs::OpenOptions::new()
            .create(true)
            .truncate(false)
            .write(true)
            .open(path)
            .with_context(|| format!("open lock {}", path.display()))?;
        // SAFETY: fd is valid for the lifetime of `f`.
        let rc = unsafe { libc::flock(f.as_raw_fd(), libc::LOCK_EX) };
        if rc != 0 {
            bail!("lock {}: {}", path.display(), std::io::Error::last_os_error());
        }
        Ok(Self(f))
    }

    /// Fails immediately when another process holds the lock.
    pub fn try_acquire(path: &Path) -> Result<Self> {
        let f = std::fs::OpenOptions::new()
            .create(true)
            .truncate(false)
            .write(true)
            .open(path)?;
        Self::try_lock(f, path)
    }

    /// Like [`FileLock::try_acquire`], but fails when `path` is missing
    /// instead of creating it.
    pub fn try_acquire_existing(path: &Path) -> Result<Self> {
        let f = std::fs::OpenOptions::new().write(true).open(path)?;
        Self::try_lock(f, path)
    }

    /// Like [`FileLock::acquire`], calling `waiting` with the time waited so
    /// far after `first` and then every `every`, while someone else holds it.
    pub fn acquire_patiently(
        path: &Path,
        first: std::time::Duration,
        every: std::time::Duration,
        mut waiting: impl FnMut(std::time::Duration),
    ) -> Result<Self> {
        if let Ok(lock) = Self::try_acquire(path) {
            return Ok(lock);
        }
        let start = std::time::Instant::now();
        let (tx, rx) = std::sync::mpsc::channel();
        let owned = path.to_path_buf();
        // A blocking flock keeps the kernel's wake-up order; polling with
        // LOCK_NB would lose to every blocked waiter.
        std::thread::spawn(move || {
            let _ = tx.send(Self::acquire(&owned));
        });
        let mut next = first;
        loop {
            match rx.recv_timeout(next.saturating_sub(start.elapsed())) {
                Ok(lock) => return lock,
                Err(std::sync::mpsc::RecvTimeoutError::Timeout) => {
                    waiting(start.elapsed());
                    next += every;
                }
                Err(std::sync::mpsc::RecvTimeoutError::Disconnected) => {
                    bail!("lock {}: waiter died", path.display())
                }
            }
        }
    }

    /// Records who holds the lock, for those waiting on it ([`LockHolder::read`]).
    pub fn note_holder(&self) {
        use std::io::{Seek, Write};
        let mut f = &self.0;
        let line = format!("{} {} {}\n", std::process::id(), now_unix(), process_label());
        let _ = f.set_len(0);
        let _ = f.seek(std::io::SeekFrom::Start(0));
        let _ = f.write_all(line.as_bytes());
    }

    fn try_lock(f: std::fs::File, path: &Path) -> Result<Self> {
        use std::os::fd::AsRawFd;
        // SAFETY: fd is valid for the lifetime of `f`.
        let rc = unsafe { libc::flock(f.as_raw_fd(), libc::LOCK_EX | libc::LOCK_NB) };
        if rc != 0 {
            bail!("{} is held by another clove process", path.display());
        }
        Ok(Self(f))
    }
}

/// The last process that took a lock with [`FileLock::note_holder`].
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct LockHolder {
    pub pid: u32,
    /// Unix time it took the lock.
    pub since: u64,
    /// Its command, like `clove refresh --all-repos`.
    pub what: String,
}

impl LockHolder {
    pub fn read(path: &Path) -> Option<Self> {
        Self::parse(&std::fs::read_to_string(path).ok()?)
    }

    pub(crate) fn parse(s: &str) -> Option<Self> {
        let mut it = s.lines().next()?.splitn(3, ' ');
        Some(Self {
            pid: it.next()?.parse().ok()?,
            since: it.next()?.parse().ok()?,
            what: it.next().unwrap_or("").trim().to_string(),
        })
    }

    /// "`clove gc` (pid 12) has held it for 3m", or a vaguer line when the
    /// record is missing or left by a process that is gone.
    pub fn describe(holder: Option<&Self>) -> String {
        // SAFETY: signal 0 only checks that the pid exists.
        match holder.filter(|h| unsafe { libc::kill(h.pid as i32, 0) } == 0) {
            Some(h) => format!(
                "`{}` (pid {}) has held it for {}",
                if h.what.is_empty() { "clove" } else { &h.what },
                h.pid,
                human_age(now_unix().saturating_sub(h.since))
            ),
            None => "another clove process holds it".into(),
        }
    }
}

/// This process's command line, short: `clove refresh --all-repos --if-stale`.
pub(crate) fn process_label() -> String {
    let mut args = std::env::args();
    let exe = args
        .next()
        .map(|a| {
            Path::new(&a)
                .file_name()
                .map_or(a.clone(), |n| n.to_string_lossy().to_string())
        })
        .unwrap_or_default();
    let rest: Vec<String> = args.filter(|a| !a.contains('\n')).take(4).collect();
    let s = std::iter::once(exe).chain(rest).collect::<Vec<_>>().join(" ");
    s.chars().take(120).collect()
}

impl Drop for FileLock {
    fn drop(&mut self) {
        use std::os::fd::AsRawFd;
        // SAFETY: fd is still open.
        unsafe { libc::flock(self.0.as_raw_fd(), libc::LOCK_UN) };
    }
}

/// [`human_bytes`], or `…` for a size not measured yet.
pub fn human_bytes_or_pending(b: Option<u64>) -> String {
    b.map_or_else(|| "…".into(), human_bytes)
}

pub fn human_bytes(b: u64) -> String {
    const UNITS: [&str; 5] = ["B", "K", "M", "G", "T"];
    let mut v = b as f64;
    let mut i = 0;
    while v >= 1024.0 && i < UNITS.len() - 1 {
        v /= 1024.0;
        i += 1;
    }
    if i == 0 {
        format!("{b}B")
    } else if v < 10.0 {
        format!("{v:.1}{}", UNITS[i])
    } else {
        format!("{v:.0}{}", UNITS[i])
    }
}

/// `500ms`, `1.2s`, `2m05s`.
pub fn human_ms(ms: f64) -> String {
    if ms < 1000.0 {
        format!("{}ms", ms.round() as u64)
    } else if ms < 60_000.0 {
        format!("{:.1}s", ms / 1000.0)
    } else {
        format!(
            "{}m{:02}s",
            (ms / 60_000.0) as u64,
            ((ms % 60_000.0) / 1000.0) as u64
        )
    }
}

/// Shortens `$HOME/...` to `~/...`. An empty or `/` home (a service's
/// environment) would match every path.
pub fn tilde(p: &Path) -> String {
    let home = home();
    match p.strip_prefix(&home) {
        Ok(rest) if !home.as_os_str().is_empty() && home != Path::new("/") => {
            format!("~/{}", rest.display())
        }
        _ => p.display().to_string(),
    }
}

pub fn human_age(secs: u64) -> String {
    match secs {
        0..=59 => format!("{secs}s"),
        60..=3599 => format!("{}m", secs / 60),
        3600..=86_399 => format!("{}h", secs / 3600),
        _ => format!("{}d", secs / 86_400),
    }
}

/// Standard base64, padded.
pub fn base64(bytes: &[u8]) -> String {
    const T: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut out = String::with_capacity(bytes.len().div_ceil(3) * 4);
    for c in bytes.chunks(3) {
        let n = (c[0] as u32) << 16 | (*c.get(1).unwrap_or(&0) as u32) << 8 | *c.get(2).unwrap_or(&0) as u32;
        for i in 0..4 {
            out.push(if i <= c.len() {
                T[(n >> (18 - 6 * i) & 63) as usize] as char
            } else {
                '='
            });
        }
    }
    out
}

pub fn data_url(mime: &str, bytes: &[u8]) -> String {
    format!("data:{mime};base64,{}", base64(bytes))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_command_past_its_deadline_is_stopped() {
        let started = std::time::Instant::now();
        // Ignores SIGTERM, as a stuck tool might: SIGKILL follows.
        let mut cmd = crate::util::command("sh");
        cmd.args(["-c", "trap '' TERM; echo $$ > \"$0\"; sleep 30 & wait"]);
        let pidfile = tempfile::NamedTempFile::new().unwrap();
        cmd.arg(pidfile.path());
        let e = output_within(&mut cmd, std::time::Duration::from_millis(300)).unwrap_err();
        assert!(
            started.elapsed() < std::time::Duration::from_secs(5),
            "{:?}",
            started.elapsed()
        );
        assert!(timed_out(&e), "{e:#}");
        let msg = format!("{e:#}");
        assert!(
            msg.contains("sleep 30") && msg.contains("did not finish within 1s"),
            "{msg}"
        );
        let pid: i32 = std::fs::read_to_string(pidfile.path())
            .unwrap()
            .trim()
            .parse()
            .unwrap();
        // SAFETY: signal 0 only checks that the pid exists; it was reaped.
        assert_ne!(unsafe { libc::kill(pid, 0) }, 0, "still running");
        let e = output_within(
            crate::util::command("sleep").arg("30"),
            std::time::Duration::from_millis(100),
        )
        .unwrap_err();
        assert!(
            format!("{e}").starts_with("`sleep 30` did not finish within 1s and was stopped"),
            "{e}"
        );
    }

    #[test]
    fn a_command_within_its_deadline_returns_as_usual() {
        let long = std::time::Duration::from_secs(30);
        assert_eq!(
            output_within(crate::util::command("echo").arg("hi"), long)
                .unwrap()
                .stdout,
            b"hi\n"
        );
        let e = output_within(
            crate::util::command("sh").args(["-c", "echo no >&2; exit 3"]),
            long,
        )
        .unwrap_err();
        assert!(!timed_out(&e));
        assert!(format!("{e:#}").contains("no"), "{e:#}");
    }

    /// A pid the command wrote to `file`, and whether it still runs.
    fn alive(file: &Path) -> (i32, bool) {
        let pid: i32 = std::fs::read_to_string(file).unwrap().trim().parse().unwrap();
        // SAFETY: signal 0 only checks that the pid exists.
        (pid, unsafe { libc::kill(pid, 0) } == 0)
    }

    /// Runs `sh -c script pidfile`; the script leaves `sleep 30` running on
    /// the command's stdout and stderr and writes its pid to the file.
    fn leaves_a_sleep(script: &str) -> (Command, tempfile::NamedTempFile) {
        let pidfile = tempfile::NamedTempFile::new().unwrap();
        let mut cmd = command("sh");
        cmd.args(["-c", script]).arg(pidfile.path());
        (cmd, pidfile)
    }

    const LEAVE_SLEEP: &str = "sleep 30 & echo $! > \"$0\"; echo out; echo err >&2";

    #[test]
    fn a_watched_command_returns_when_it_exits_not_when_its_leftovers_do() {
        let (mut cmd, pidfile) = leaves_a_sleep(LEAVE_SLEEP);
        let started = std::time::Instant::now();
        let out = output_watched(&mut cmd, Watch::default()).unwrap();
        assert!(
            started.elapsed() < std::time::Duration::from_secs(5),
            "{:?}",
            started.elapsed()
        );
        assert_eq!(out.stdout, b"out\n");
        assert_eq!(out.stderr, b"err\n");
        let (pid, running) = alive(pidfile.path());
        // What a hook started on purpose (a watcher, a daemon) keeps running.
        assert!(running);
        unsafe { libc::kill(pid, libc::SIGKILL) };

        let e = output_watched(
            command("sh").args(["-c", "echo no >&2; exit 3"]),
            Watch::default(),
        )
        .unwrap_err();
        assert!(format!("{e:#}").contains("no"), "{e:#}");
    }

    #[test]
    fn a_cancelled_watched_command_stops_with_its_process_group() {
        let (mut cmd, pidfile) = leaves_a_sleep("sleep 30 & echo $! > \"$0\"; wait");
        let started = std::time::Instant::now();
        let cancel = || started.elapsed() > std::time::Duration::from_millis(300);
        let slow_said = std::sync::atomic::AtomicBool::new(false);
        let slow = || slow_said.store(true, std::sync::atomic::Ordering::SeqCst);
        let e = output_watched(
            &mut cmd,
            Watch {
                cancel: Some(&cancel),
                slow: Some((std::time::Duration::from_millis(100), &slow)),
            },
        )
        .unwrap_err();
        assert!(
            started.elapsed() < std::time::Duration::from_secs(5),
            "{:?}",
            started.elapsed()
        );
        assert!(
            matches!(
                crate::error::Refusal::of(&e),
                Some(crate::error::Refusal::Cancelled { .. })
            ),
            "{e:#}"
        );
        assert!(slow_said.load(std::sync::atomic::Ordering::SeqCst));
        let (_, running) = alive(pidfile.path());
        assert!(!running, "the background sleep outlived the cancel");
    }

    #[test]
    fn a_command_with_a_deadline_returns_when_it_exits_not_when_its_leftovers_do() {
        let (mut cmd, pidfile) = leaves_a_sleep(LEAVE_SLEEP);
        let started = std::time::Instant::now();
        let out = output_within(&mut cmd, std::time::Duration::from_secs(20)).unwrap();
        assert!(
            started.elapsed() < std::time::Duration::from_secs(5),
            "{:?}",
            started.elapsed()
        );
        assert_eq!(out.stdout, b"out\n");
        assert_eq!(out.stderr, b"err\n");
        let (pid, _) = alive(pidfile.path());
        unsafe { libc::kill(pid, libc::SIGKILL) };
    }

    #[test]
    fn base64_pads() {
        assert_eq!(base64(b""), "");
        assert_eq!(base64(b"f"), "Zg==");
        assert_eq!(base64(b"fo"), "Zm8=");
        assert_eq!(base64(b"foo"), "Zm9v");
        assert_eq!(base64(b"hello, world"), "aGVsbG8sIHdvcmxk");
    }

    #[test]
    fn durations() {
        assert_eq!(human_ms(8.2), "8ms");
        assert_eq!(human_ms(500.0), "500ms");
        assert_eq!(human_ms(999.4), "999ms");
        assert_eq!(human_ms(1240.0), "1.2s");
        assert_eq!(human_ms(125_000.0), "2m05s");
    }

    #[test]
    fn tilde_shortens_only_under_home() {
        let h = home();
        if h.as_os_str().is_empty() || h == Path::new("/") {
            return;
        }
        assert_eq!(tilde(&h.join("src/mono")), "~/src/mono");
        assert_eq!(tilde(Path::new("/opt/x")), "/opt/x");
    }

    #[test]
    fn expands_templates() {
        let p = expand(
            "{repo_parent}/{repo}.clove",
            &[("repo", "mono"), ("repo_parent", "/src")],
        );
        assert_eq!(p, PathBuf::from("/src/mono.clove"));
    }

    #[test]
    fn slugs_parent_dirs() {
        assert_eq!(path_slug(Path::new("/opt/work")), "opt-work");
        assert_eq!(path_slug(Path::new("/opt/My Work!/x")), "opt-my-work-x");
        assert_eq!(path_slug(Path::new("/")), "root");
        let h = home();
        if h.as_os_str().is_empty() || h == Path::new("/") {
            return;
        }
        let a = path_slug(&h.join("Projects/authora"));
        let b = path_slug(&h.join("Projects/photopea"));
        assert_eq!(
            (a.as_str(), b.as_str()),
            ("projects-authora", "projects-photopea")
        );
        assert_eq!(path_slug(&h), "home");
    }

    #[test]
    fn concurrent_atomic_writes_never_mix() {
        use std::os::unix::fs::PermissionsExt;
        let d = tempfile::tempdir().unwrap();
        let path = d.path().join("meta.json");
        write_atomic(&path, b"first").unwrap();
        std::fs::set_permissions(&path, std::fs::Permissions::from_mode(0o600)).unwrap();
        let bodies: Vec<Vec<u8>> = (0..8u8).map(|i| vec![b'a' + i; 64 << 10]).collect();
        std::thread::scope(|s| {
            for b in &bodies {
                let path = &path;
                s.spawn(move || {
                    for _ in 0..20 {
                        write_atomic(path, b).unwrap();
                    }
                });
            }
        });
        let got = std::fs::read(&path).unwrap();
        assert!(bodies.contains(&got), "a torn write");
        let mode = std::fs::metadata(&path).unwrap().permissions().mode();
        assert_eq!(mode & 0o777, 0o600);
        let left: Vec<_> = std::fs::read_dir(d.path())
            .unwrap()
            .flatten()
            .map(|e| e.file_name())
            .collect();
        assert_eq!(left, ["meta.json"]);
    }

    #[test]
    fn human_units() {
        assert_eq!(human_bytes(512), "512B");
        assert_eq!(human_bytes(3 * 1024 * 1024 * 1024 / 2), "1.5G");
        assert_eq!(human_age(7200), "2h");
    }

    #[test]
    fn a_lock_holder_reads_back_and_a_dead_one_is_vague() {
        let h = LockHolder::parse("42 1700000000 clove refresh --all-repos\n").unwrap();
        assert_eq!(
            h,
            LockHolder {
                pid: 42,
                since: 1_700_000_000,
                what: "clove refresh --all-repos".into()
            }
        );
        assert_eq!(LockHolder::parse("").map(|h| h.pid), None);
        assert_eq!(LockHolder::parse("x 1 y"), None);
        let me = LockHolder {
            pid: std::process::id(),
            since: now_unix() - 130,
            what: "clove gc".into(),
        };
        assert!(
            LockHolder::describe(Some(&me)).starts_with("`clove gc` (pid "),
            "{}",
            LockHolder::describe(Some(&me))
        );
        assert!(LockHolder::describe(Some(&me)).ends_with("for 2m"));
        let gone = LockHolder {
            pid: i32::MAX as u32,
            ..me
        };
        assert_eq!(
            LockHolder::describe(Some(&gone)),
            "another clove process holds it"
        );
        assert_eq!(LockHolder::describe(None), "another clove process holds it");
    }
}

#[cfg(all(test, target_os = "macos"))]
mod private_size_tests {
    #[test]
    fn clone_shares_blocks() {
        let d = tempfile::tempdir().unwrap();
        let a = d.path().join("a");
        std::fs::write(&a, vec![7u8; 4 << 20]).unwrap();
        let b = d.path().join("b");
        super::clonefile(&a, &b).unwrap();
        assert!(
            super::private_bytes(&b) < 1 << 20,
            "fresh clone shares its blocks"
        );
        {
            use std::io::Write;
            let mut f = std::fs::File::create(&b).unwrap();
            f.write_all(&vec![9u8; 4 << 20]).unwrap();
            // APFS allocates on flush; measuring before it can read low.
            f.sync_all().unwrap();
        }
        assert!(super::private_bytes(&b) >= 4 << 20);
    }

    /// `cargo test -p clove-core --release -- --ignored private_size_under_load --nocapture`
    /// A clone with 100k extents of its own, measured by 20 threads at once
    /// (a UI's refetches piling up), raw and one call at a time.
    #[test]
    #[ignore]
    fn private_size_under_load() {
        use std::io::{Seek, SeekFrom, Write};
        use std::time::Instant;
        const BLOCKS: u64 = 100_000;
        let d = tempfile::tempdir().unwrap();
        let (a, b) = (d.path().join("a"), d.path().join("b"));
        let blk = vec![7u8; 4096];
        let mut f = std::fs::File::create(&a).unwrap();
        for i in 0..BLOCKS {
            f.seek(SeekFrom::Start(i * 8192)).unwrap();
            f.write_all(&blk).unwrap();
        }
        f.sync_all().unwrap();
        super::clonefile(&a, &b).unwrap();
        let mut f = std::fs::OpenOptions::new().write(true).open(&b).unwrap();
        for i in (0..BLOCKS).step_by(2) {
            f.seek(SeekFrom::Start(i * 8192)).unwrap();
            f.write_all(&[9u8; 4096]).unwrap();
        }
        f.sync_all().unwrap();
        let run = |name: &str, measure: fn(&std::path::Path) -> u64| {
            let start = Instant::now();
            std::thread::scope(|s| {
                for _ in 0..20 {
                    s.spawn(|| {
                        for _ in 0..5 {
                            measure(&b);
                        }
                    });
                }
            });
            let ms = start.elapsed().as_millis();
            println!("{name}: 100 calls on 20 threads in {ms} ms");
        };
        let one = Instant::now();
        super::private_bytes_now(&b);
        println!("one call alone: {} ms", one.elapsed().as_millis());
        run("raw", super::private_bytes_now);
        run("one at a time", super::private_bytes);
    }
}
