//! `benchlens export html --profile P --w W`: the Summary settings the file opens with, checked like the
//! `profile` / `w` of `GET /api/export.html` (same validation function), and the file without them unchanged.

use std::path::{Path, PathBuf};
use std::process::Command;

fn repo() -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR")).join("../..")
}

fn benchlens(db: &Path) -> Command {
    let mut c = Command::new(env!("CARGO_BIN_EXE_benchlens"));
    c.arg("--db").arg(db).env_remove("BENCHLENS_DB");
    c
}

/// The JSON of `<script id="benchlens-data">` of an exported page.
fn data_of(html: &str) -> serde_json::Value {
    let at = html.find("id=\"benchlens-data\">").unwrap() + "id=\"benchlens-data\">".len();
    let end = at + html[at..].find("</script>").unwrap();
    serde_json::from_str(&html[at..end]).unwrap()
}

#[test]
fn profile_and_w_flags() {
    let dir = Path::new(env!("CARGO_TARGET_TMPDIR")).join("export-html-opening");
    let _ = std::fs::remove_dir_all(&dir);
    std::fs::create_dir_all(&dir).unwrap();
    let db = dir.join("benchlens.db");
    let ok = benchlens(&db)
        .args(["import"])
        .arg(repo().join("tests/fixtures/v0.2.1"))
        .arg(repo().join("tests/fixtures/v0.2.3"))
        .arg("--registry")
        .arg(repo().join("examples/poc-2026-11/registry.tsv"))
        .output()
        .unwrap();
    assert!(ok.status.success());
    let export = |extra: &[&str], name: &str| {
        let out = dir.join(name);
        let r = benchlens(&db)
            .args(["export", "html", "--base", "group:x86-high"])
            .args(["--other", "group:arm64-high", "-o"])
            .arg(&out)
            .args(extra)
            .output()
            .unwrap();
        (r, out)
    };

    let (r, plain) = export(&[], "plain.html");
    assert!(r.status.success());
    let plain = std::fs::read_to_string(plain).unwrap();
    let d = data_of(&plain);
    assert!(d.get("profile").is_none() && d.get("w").is_none(), "{d}");
    // empty values are the same as absent: the file differs from the plain one only in `exported_at`
    let (r, empty) = export(&["--profile", "", "--w", ""], "empty.html");
    assert!(r.status.success());
    let mut e = data_of(&std::fs::read_to_string(empty).unwrap());
    e["exported_at"] = d["exported_at"].clone();
    assert_eq!(e, d);

    let (r, db_html) = export(&["--profile", "db"], "db.html");
    assert!(r.status.success());
    let d = data_of(&std::fs::read_to_string(db_html).unwrap());
    assert_eq!(d["profile"], "db");
    assert!(d.get("w").is_none());

    let w = "cpu:3,disk:0.25,mem:0,net:1,pg:12.5,web:0";
    let (r, custom) = export(&["--profile", "custom", "--w", w], "custom.html");
    assert!(r.status.success());
    let d = data_of(&std::fs::read_to_string(custom).unwrap());
    assert_eq!(
        (d["profile"].as_str(), d["w"].as_str()),
        (Some("custom"), Some(w))
    );
}

#[test]
fn bad_profile_or_w_is_an_error_and_writes_nothing() {
    let dir = Path::new(env!("CARGO_TARGET_TMPDIR")).join("export-html-opening-bad");
    let _ = std::fs::remove_dir_all(&dir);
    std::fs::create_dir_all(&dir).unwrap();
    let db = dir.join("benchlens.db");
    assert!(benchlens(&db)
        .arg("import")
        .arg(repo().join("tests/fixtures/v0.2.3"))
        .output()
        .unwrap()
        .status
        .success());
    let long = "a".repeat(33);
    let long_w = "a".repeat(201);
    let cases: [(&str, &str, &str); 4] = [
        ("--profile", "</script>", "profile"),
        ("--profile", &long, "profile"),
        ("--w", "cpu:1 web:2", "w"),
        ("--w", &long_w, "w"),
    ];
    for (flag, value, what) in cases {
        let out = dir.join("never.html");
        let r = benchlens(&db)
            .args([
                "export",
                "html",
                "--base",
                "x86-std-r2",
                "--other",
                "x86-high-r2",
                "-o",
            ])
            .arg(&out)
            .args([flag, value])
            .output()
            .unwrap();
        let err = String::from_utf8_lossy(&r.stderr);
        assert!(!r.status.success(), "{flag} {value}");
        assert!(err.contains("letters, digits"), "{err}");
        assert!(
            err.contains(&format!("--{what}")) || err.contains(what),
            "{err}"
        );
        assert!(!out.exists(), "{flag} {value} wrote a file");
    }
}
