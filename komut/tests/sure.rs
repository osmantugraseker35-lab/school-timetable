use std::process::Command;

#[test]
fn bad_seconds_are_refused_without_a_panic() {
    let school = concat!(env!("CARGO_MANIFEST_DIR"), "/../ornekler/lise.json");
    for (seconds, lang, message) in [
        ("nan", "en", "-s: \"nan\" is not a number of seconds.\n"),
        ("-1", "en", "-s: \"-1\" is not a number of seconds.\n"),
        ("-inf", "en", "-s: \"-inf\" is not a number of seconds.\n"),
        ("NaN", "tr", "-s: \"NaN\" bir saniye sayısı değil.\n"),
    ] {
        let out = Command::new(env!("CARGO_BIN_EXE_cizelge")).args(["solve", school, "-s", seconds, "--lang", lang]).output().unwrap();
        assert_eq!((out.status.code(), String::from_utf8_lossy(&out.stderr).as_ref()), (Some(2), message), "{seconds}");
    }
}
