use std::fs;
use std::process::ExitCode;
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::{Duration, Instant};

use cizelge::check::{Faults, faults, violations};
use cizelge::explain::{Explanation, describe};
use cizelge::generate;
use cizelge::school::{Placement, School, SchoolFile};
use cizelge::search::{Search, State};
use serde::{Deserialize, Serialize};

static TURKISH: AtomicBool = AtomicBool::new(false);

fn turkish() -> bool {
    TURKISH.load(Ordering::Relaxed)
}

/// İngilizce ve Türkçe biçim; seçilen `--lang` ile.
macro_rules! say {
    ($english:literal, $turkish:literal $(, $arg:expr)*) => {
        if turkish() { format!($turkish $(, $arg)*) } else { format!($english $(, $arg)*) }
    };
}

fn usage() -> &'static str {
    if turkish() { USAGE_TR } else { USAGE_EN }
}

const USAGE_TR: &str = "\
cizelge coz okul.json [-s saniye] [-o program.json] [--onceki program.json] [--tohum sayı]
cizelge denetle okul.json program.json
cizelge ornek sınıf-sayısı [tohum]
--lang tr|en   yazıların dili (varsayılan: en)

coz      Programı bulur, süre bitene kadar iyileştirir (30 saniye). Program çıkmıyorsa nedenini yazar.
         --onceki verilirse kilitli bloklar yerinde kalır, ötekiler de elden geldiğince oynatılmaz.
denetle  Hazır programda kurala uymayan yerleri yazar.
ornek    Denemek için uydurma bir okul üretir.

Çıkış kodu: 0 program var, 1 program yok ya da kurala uymuyor, 2 hata, 3 süre yetmedi.";

const USAGE_EN: &str = "\
cizelge solve school.json [-s seconds] [-o table.json] [--previous table.json] [--seed number]
cizelge check school.json table.json
cizelge sample classes [seed]
--lang tr|en   language of the output (default: en)

solve    Finds a timetable and improves it until the time is up (30 seconds). If there is none, says why.
         With --previous, locked blocks stay where they are and the others move as little as possible.
check    Lists the places where a finished timetable breaks a rule.
sample   Makes up a school to try.

Exit code: 0 there is a timetable, 1 there is none or a rule is broken, 2 error, 3 not enough time.";

/// Neden aranırken harcanacak çakışma.
const EFFORT: u64 = 300_000;

/// Sayfanın kaydettiği dosyayla aynı biçim.
#[derive(Serialize, Deserialize)]
struct TableFile {
    #[serde(rename = "okul", default)]
    school: Option<SchoolFile>,
    #[serde(rename = "program")]
    table: Vec<Placement>,
    #[serde(rename = "kusurlar", default, skip_deserializing)]
    faults: Faults,
    /// Daha iyisinin olmadığı kanıtlandı.
    #[serde(rename = "enIyi", default, skip_deserializing)]
    best: bool,
}

fn main() -> ExitCode {
    let args: Vec<String> = std::env::args().skip(1).collect();
    let done = take_language(&args).and_then(|args| match args[..] {
        ["solve" | "coz", school, ref options @ ..] => solve(school, options),
        ["check" | "denetle", school, table] => check(school, table),
        ["sample" | "ornek", classes] => sample(classes, "1"),
        ["sample" | "ornek", classes, seed] => sample(classes, seed),
        ["-h" | "--help" | "help" | "yardim"] => {
            println!("{}", usage());
            Ok(0)
        }
        _ => Err(usage().into()),
    });
    match done {
        Ok(code) => ExitCode::from(code),
        Err(message) => {
            eprintln!("{message}");
            ExitCode::from(2)
        }
    }
}

/// `--lang` komutun neresinde olursa olsun ayrılır.
fn take_language(args: &[String]) -> Result<Vec<&str>, String> {
    let mut args = args.iter().map(String::as_str);
    let mut rest = Vec::new();
    while let Some(arg) = args.next() {
        let value = match arg.strip_prefix("--lang=") {
            Some(value) => value,
            None if arg == "--lang" => args.next().unwrap_or_default(),
            None => {
                rest.push(arg);
                continue;
            }
        };
        match value {
            "tr" => TURKISH.store(true, Ordering::Relaxed),
            "en" => TURKISH.store(false, Ordering::Relaxed),
            other => return Err(format!("--lang {other}: tr, en")),
        }
    }
    Ok(rest)
}

fn read(path: &str) -> Result<String, String> {
    fs::read_to_string(path).map_err(|error| format!("{path}: {error}"))
}

/// Okul tek başına da olabilir, sayfanın kaydettiği dosyanın içinde de.
fn read_school(path: &str) -> Result<(SchoolFile, School), String> {
    let mut json: serde_json::Value = serde_json::from_str(&read(path)?).map_err(|error| format!("{path}: {error}"))?;
    let own = json.get_mut("okul").map(serde_json::Value::take).unwrap_or(json);
    let file: SchoolFile = serde_json::from_value(own).map_err(|error| format!("{path}: {error}"))?;
    let school = School::read(&file, !turkish()).map_err(|error| format!("{path}: {error}"))?;
    Ok((file, school))
}

fn read_table(school: &School, path: &str) -> Result<Vec<Placement>, String> {
    let file: TableFile = serde_json::from_str(&read(path)?).map_err(|error| format!("{path}: {error}"))?;
    match file.table.iter().find(|block| !block.is_inside(school)) {
        Some(block) => Err(say!("{path}: {block:?} does not fit this school.", "{path}: {block:?} bu okula uymuyor.")),
        None => Ok(file.table),
    }
}

fn number<T: std::str::FromStr>(name: &str, text: &str) -> Result<T, String> {
    text.parse().map_err(|_| say!("{name}: \"{text}\" is not a number.", "{name}: \"{text}\" sayı değil."))
}

fn solve(path: &str, options: &[&str]) -> Result<u8, String> {
    let (file, school) = read_school(path)?;
    let (mut seconds, mut seed, mut output, mut before) = (30.0, 1, None, Vec::new());
    for pair in options.chunks(2) {
        match *pair {
            ["-s", text] => {
                seconds = match text.parse::<f64>() {
                    Ok(number) if number >= 0.0 => number.min(1e6),
                    _ => return Err(say!("-s: \"{text}\" is not a number of seconds.", "-s: \"{text}\" bir saniye sayısı değil.")),
                };
            }
            ["--seed" | "--tohum", text] => seed = number(pair[0], text)?,
            ["-o", path] => output = Some(path),
            ["--previous" | "--onceki", path] => before = read_table(&school, path)?,
            _ => return Err(usage().into()),
        }
    }
    let locked: Vec<Placement> = before.iter().copied().filter(|block| block.locked).collect();

    let (start, limit) = (Instant::now(), Duration::from_secs_f64(seconds));
    let mut search = Search::new(school, &locked, &before, seed);
    let mut told = None;
    while !matches!(search.step(2000), State::Best | State::Impossible) && start.elapsed() < limit {
        if search.state == State::Improving && told != Some(search.faults) {
            told = Some(search.faults);
            eprintln!("{:7.1} s  {}", start.elapsed().as_secs_f64(), summary(search.faults));
        }
    }
    match search.state {
        State::Impossible => {
            eprintln!("{}", say!("There is no timetable.", "Program çıkmıyor."));
            explain(search.school(), &locked);
            return Ok(1);
        }
        State::Looking => {
            eprintln!(
                "{}",
                say!(
                    "No timetable found in {seconds} seconds, and none could be ruled out.",
                    "{seconds} saniyede program bulunamadı, olmadığı da gösterilemedi."
                )
            );
            return Ok(3);
        }
        State::Best => {
            let (time, faults) = (start.elapsed().as_secs_f64(), summary(search.faults));
            eprintln!("{}", say!("{time:7.1} s  {faults}. Nothing better exists.", "{time:7.1} s  {faults}. Daha iyisi yok."));
        }
        State::Improving => eprintln!("{:7.1} s  {}", start.elapsed().as_secs_f64(), summary(search.faults)),
    }
    let mut table = search.table.clone();
    table.iter_mut().for_each(|block| block.locked = locked.iter().any(|lock| (lock.course, lock.slot) == (block.course, block.slot)));
    let json = serde_json::to_string(&TableFile { school: Some(file), table, faults: search.faults, best: search.state == State::Best })
        .map_err(|error| error.to_string())?;
    match output {
        Some(path) => fs::write(path, json).map_err(|error| format!("{path}: {error}"))?,
        None => println!("{json}"),
    }
    Ok(0)
}

fn summary(faults: Faults) -> String {
    let mut parts = vec![say!("gaps: {}", "{} boş saat", faults.gaps), say!("single-lesson days: {}", "{} tek derslik gün", faults.lone)];
    parts.push(say!("unwanted hours: {}", "{} istenmeyen saat", faults.avoided));
    if faults.misplaced > 0 {
        parts.push(say!("lessons with hours out of place: {}", "{} saati istenen yerde olmayan ders", faults.misplaced));
    }
    if faults.moved > 0 {
        parts.push(say!("blocks moved: {}", "{} oynatılan blok", faults.moved));
    }
    parts.join(", ")
}

fn explain(school: &School, locked: &[Placement]) {
    let Some(mut found) = Explanation::find(school, locked, EFFORT) else {
        eprintln!("{}", say!("The reason could not be found quickly.", "Nedeni kısa sürede bulunamadı."));
        return;
    };
    if let Some(headline) = &found.headline {
        eprintln!("{headline}");
    } else {
        eprintln!("{}", say!("These rules cannot all hold:", "Şu kurallar birlikte sağlanamıyor:"));
        found.rules.iter().for_each(|&rule| eprintln!("  {}", describe(school, locked, rule).text));
    }
    eprintln!("\n{}", say!("Removing any one of these would give a timetable:", "Tek başına şunlardan biri kalksa program çıkıyor:"));
    let mut told = 0;
    while found.next_relief(EFFORT / 100) {
        for &rule in &found.relief[told..] {
            eprintln!("  {}", describe(school, locked, rule).text);
        }
        told = found.relief.len();
    }
    if told == 0 {
        eprintln!("  {}", say!("(none, more than one has to change)", "(yok, birden fazlasını değiştirmek gerekiyor)"));
    }
}

fn check(school: &str, table: &str) -> Result<u8, String> {
    let (_, school) = read_school(school)?;
    let table = read_table(&school, table)?;
    let found = violations(&school, &table);
    for violation in &found {
        let place = violation.slot.map(|slot| format!(" ({})", school.slot_name(slot))).unwrap_or_default();
        println!("{}{place}", describe(&school, &[], violation.rule).text);
    }
    let (count, summary) = (found.len(), summary(faults(&school, &table, &[])));
    println!("{}", say!("violations: {count}, {summary}", "{count} ihlal, {summary}"));
    Ok(u8::from(!found.is_empty()))
}

fn sample(classes: &str, seed: &str) -> Result<u8, String> {
    let classes = number(&say!("number of classes", "sınıf sayısı"), classes)?;
    if !(1..=60).contains(&classes) {
        return Err(say!("The number of classes must be between 1 and 60.", "Sınıf sayısı 1 ile 60 arasında olmalı."));
    }
    let file = generate::school(classes, number(&say!("seed", "tohum"), seed)?);
    println!("{}", serde_json::to_string(&file).map_err(|error| error.to_string())?);
    Ok(0)
}
