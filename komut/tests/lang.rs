use std::process::{Command, Output};

fn run(args: &[&str]) -> Output {
    Command::new(env!("CARGO_BIN_EXE_cizelge")).args(args).output().unwrap()
}

fn text(bytes: &[u8]) -> &str {
    std::str::from_utf8(bytes).unwrap()
}

#[test]
fn english_by_default_turkish_on_request() {
    let folder = std::env::temp_dir().join(format!("cizelge-dil-{}", std::process::id()));
    std::fs::create_dir_all(&folder).unwrap();
    let path = |name: &str| folder.join(name).to_str().unwrap().to_owned();
    let (school, empty, table) = (path("okul.json"), path("bos.json"), path("program.json"));
    let sample = run(&["sample", "3"]);
    assert_eq!(sample.stdout, run(&["ornek", "3", "--lang", "tr"]).stdout);
    std::fs::write(&school, &sample.stdout).unwrap();
    std::fs::write(&empty, r#"{"program":[]}"#).unwrap();

    assert!(text(&run(&["--help"]).stdout).starts_with("cizelge solve school.json"));
    assert!(text(&run(&["yardim", "--lang", "tr"]).stdout).starts_with("cizelge coz okul.json"));
    assert_eq!(run(&["help", "--lang", "de"]).status.code(), Some(2));
    assert_eq!(text(&run(&["sample", "0"]).stderr), "The number of classes must be between 1 and 60.\n");
    assert_eq!(text(&run(&["ornek", "0", "--lang=tr"]).stderr), "Sınıf sayısı 1 ile 60 arasında olmalı.\n");

    let english = run(&["check", &school, &empty]);
    let turkish = run(&["denetle", &school, &empty, "--lang", "tr"]);
    assert_eq!((english.status.code(), turkish.status.code()), (Some(1), Some(1)));
    assert!(text(&english.stdout).contains("\nviolations: "), "{}", text(&english.stdout));
    assert!(text(&turkish.stdout).contains(" ihlal, "), "{}", text(&turkish.stdout));

    let solved = run(&["solve", &school, "-s", "5", "-o", &table, "--seed", "1"]);
    assert_eq!(solved.status.code(), Some(0));
    assert!(text(&solved.stderr).contains("unwanted hours: "), "{}", text(&solved.stderr));
    let solved = run(&["coz", &school, "-s", "5", "-o", &table, "--onceki", &table, "--lang", "tr"]);
    assert_eq!(solved.status.code(), Some(0));
    assert!(text(&solved.stderr).contains("istenmeyen saat"), "{}", text(&solved.stderr));
    assert!(std::fs::read_to_string(&table).unwrap().contains("\"program\":["));
    std::fs::remove_dir_all(folder).unwrap();
}
