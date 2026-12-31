use std::fs;
use std::process::ExitCode;
use std::time::{Duration, Instant};

use cizelge::check::{Faults, faults, violations};
use cizelge::explain::{Explanation, describe};
use cizelge::generate;
use cizelge::school::{Placement, School, SchoolFile};
use cizelge::search::{Search, State};
use serde::{Deserialize, Serialize};

const USAGE: &str = "\
cizelge coz okul.json [-s saniye] [-o program.json] [--onceki program.json] [--tohum sayı]
cizelge denetle okul.json program.json
cizelge ornek sınıf-sayısı [tohum]

coz      Programı bulur, süre bitene kadar iyileştirir (30 saniye). Program çıkmıyorsa nedenini yazar.
         --onceki verilirse kilitli bloklar yerinde kalır, ötekiler de elden geldiğince oynatılmaz.
denetle  Hazır programda kurala uymayan yerleri yazar.
ornek    Denemek için uydurma bir okul üretir.

Çıkış kodu: 0 program var, 1 program yok ya da kurala uymuyor, 2 hata, 3 süre yetmedi.";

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
    let args: Vec<&str> = args.iter().map(String::as_str).collect();
    let done = match args[..] {
        ["coz", school, ref options @ ..] => solve(school, options),
        ["denetle", school, table] => check(school, table),
        ["ornek", classes] => sample(classes, "1"),
        ["ornek", classes, seed] => sample(classes, seed),
        ["-h" | "--help" | "yardim"] => {
            println!("{USAGE}");
            Ok(0)
        }
        _ => Err(USAGE.into()),
    };
    match done {
        Ok(code) => ExitCode::from(code),
        Err(message) => {
            eprintln!("{message}");
            ExitCode::from(2)
        }
    }
}

fn read(path: &str) -> Result<String, String> {
    fs::read_to_string(path).map_err(|error| format!("{path}: {error}"))
}

/// Okul tek başına da olabilir, sayfanın kaydettiği dosyanın içinde de.
fn read_school(path: &str) -> Result<(SchoolFile, School), String> {
    let mut json: serde_json::Value = serde_json::from_str(&read(path)?).map_err(|error| format!("{path}: {error}"))?;
    let own = json.get_mut("okul").map(serde_json::Value::take).unwrap_or(json);
    let file: SchoolFile = serde_json::from_value(own).map_err(|error| format!("{path}: {error}"))?;
    let school = School::new(&file).map_err(|error| format!("{path}: {error}"))?;
    Ok((file, school))
}

fn read_table(school: &School, path: &str) -> Result<Vec<Placement>, String> {
    let file: TableFile = serde_json::from_str(&read(path)?).map_err(|error| format!("{path}: {error}"))?;
    match file.table.iter().find(|block| !block.is_inside(school)) {
        Some(block) => Err(format!("{path}: {block:?} bu okula uymuyor.")),
        None => Ok(file.table),
    }
}

fn number<T: std::str::FromStr>(name: &str, text: &str) -> Result<T, String> {
    text.parse().map_err(|_| format!("{name}: \"{text}\" sayı değil."))
}

fn solve(path: &str, options: &[&str]) -> Result<u8, String> {
    let (file, school) = read_school(path)?;
    let (mut seconds, mut seed, mut output, mut before) = (30.0, 1, None, Vec::new());
    for pair in options.chunks(2) {
        match *pair {
            ["-s", text] => seconds = number::<f64>("-s", text)?.clamp(0.0, 1e6),
            ["--tohum", text] => seed = number("--tohum", text)?,
            ["-o", path] => output = Some(path),
            ["--onceki", path] => before = read_table(&school, path)?,
            _ => return Err(USAGE.into()),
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
            eprintln!("Program çıkmıyor.");
            explain(search.school(), &locked);
            return Ok(1);
        }
        State::Looking => {
            eprintln!("{seconds} saniyede program bulunamadı, olmadığı da gösterilemedi.");
            return Ok(3);
        }
        State::Best => eprintln!("{:7.1} s  {}. Daha iyisi yok.", start.elapsed().as_secs_f64(), summary(search.faults)),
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
    let mut parts = vec![format!("{} boş saat", faults.gaps), format!("{} tek derslik gün", faults.lone)];
    parts.push(format!("{} istenmeyen saat", faults.avoided));
    if faults.misplaced > 0 {
        parts.push(format!("{} saati istenen yerde olmayan ders", faults.misplaced));
    }
    if faults.moved > 0 {
        parts.push(format!("{} oynatılan blok", faults.moved));
    }
    parts.join(", ")
}

fn explain(school: &School, locked: &[Placement]) {
    let Some(mut found) = Explanation::find(school, locked, EFFORT) else {
        eprintln!("Nedeni kısa sürede bulunamadı.");
        return;
    };
    if let Some(headline) = &found.headline {
        eprintln!("{headline}");
    } else {
        eprintln!("Şu kurallar birlikte sağlanamıyor:");
        found.rules.iter().for_each(|&rule| eprintln!("  {}", describe(school, locked, rule).text));
    }
    eprintln!("\nTek başına şunlardan biri kalksa program çıkıyor:");
    let mut told = 0;
    while found.next_relief(EFFORT / 100) {
        for &rule in &found.relief[told..] {
            eprintln!("  {}", describe(school, locked, rule).text);
        }
        told = found.relief.len();
    }
    if told == 0 {
        eprintln!("  (yok, birden fazlasını değiştirmek gerekiyor)");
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
    println!("{} ihlal, {}", found.len(), summary(faults(&school, &table, &[])));
    Ok(u8::from(!found.is_empty()))
}

fn sample(classes: &str, seed: &str) -> Result<u8, String> {
    let classes = number("sınıf sayısı", classes)?;
    if !(1..=60).contains(&classes) {
        return Err("Sınıf sayısı 1 ile 60 arasında olmalı.".into());
    }
    let file = generate::school(classes, number("tohum", seed)?);
    println!("{}", serde_json::to_string(&file).map_err(|error| error.to_string())?);
    Ok(0)
}
