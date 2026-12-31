//! Çözücünün tarayıcı için dışa açılan yüzü.
//!
//! Sayfa `girdi(boy)` ile yer ister, JSON metnini oraya yazar ve bir işlev çağırır. Sonuç `cikti()` adresinde
//! `cikti_boyu()` baytlık JSON'dur, sonraki çağrıya kadar geçerlidir.

use std::cell::RefCell;

use cizelge::check::{Violation, faults, violations};
use cizelge::count::shortage;
use cizelge::explain::{Explanation, describe};
use cizelge::school::{Placement, School, SchoolFile};
use cizelge::search::{Search, State};
use serde::Deserialize;
use serde_json::{Value, json};

#[derive(Default)]
struct Session {
    school: Option<School>,
    locked: Vec<Placement>,
    search: Option<Search>,
    explanation: Option<Explanation>,
    /// Sayfaya bildirilmiş öneri sayısı.
    told: usize,
}

thread_local! {
    static INPUT: RefCell<Vec<u8>> = const { RefCell::new(Vec::new()) };
    static OUTPUT: RefCell<Vec<u8>> = const { RefCell::new(Vec::new()) };
    static SESSION: RefCell<Session> = RefCell::default();
}

#[unsafe(no_mangle)]
extern "C" fn girdi(length: usize) -> *mut u8 {
    INPUT.with_borrow_mut(|input| {
        input.clear();
        input.resize(length, 0);
        input.as_mut_ptr()
    })
}

#[unsafe(no_mangle)]
extern "C" fn cikti() -> *const u8 {
    OUTPUT.with_borrow(|output| output.as_ptr())
}

#[unsafe(no_mangle)]
extern "C" fn cikti_boyu() -> usize {
    OUTPUT.with_borrow(Vec::len)
}

fn answer(work: impl FnOnce(&mut Session) -> Result<Value, String>) {
    let value = SESSION.with_borrow_mut(work).unwrap_or_else(|error| json!({ "hata": error }));
    OUTPUT.set(value.to_string().into_bytes());
}

fn input<T: for<'a> Deserialize<'a>>() -> Result<T, String> {
    INPUT.with_borrow(|input| serde_json::from_slice(input)).map_err(|error| error.to_string())
}

/// Okul dosyası ve sayfanın dili.
#[derive(Deserialize)]
struct Input {
    #[serde(default)]
    dil: Option<String>,
    #[serde(flatten)]
    file: SchoolFile,
}

fn ready(school: &Option<School>) -> Result<&School, String> {
    school.as_ref().ok_or_else(|| "Önce okul verilmeli.".into())
}

/// Okul İngilizce verildiyse ilk cümle, değilse ikincisi.
fn pick(school: &Option<School>, english: &str, turkish: &str) -> String {
    if school.as_ref().is_some_and(|school| school.english) { english.into() } else { turkish.into() }
}

/// Okulu alır, öteki bütün çağrılar buna göre yanıtlanır.
#[unsafe(no_mangle)]
extern "C" fn okul() {
    answer(|session| {
        *session = Session::default();
        let Input { dil, file } = input()?;
        session.school = Some(School::read(&file, dil.as_deref() == Some("en"))?);
        Ok(json!({}))
    });
}

fn table(school: &School) -> Result<Vec<Placement>, String> {
    let table: Vec<Placement> = input()?;
    match table.iter().find(|block| !block.is_inside(school)) {
        Some(block) if school.english => Err(format!("The timetable does not match the school: {block:?}")),
        Some(block) => Err(format!("Program okula uymuyor: {block:?}")),
        None => Ok(table),
    }
}

fn violation(school: &School, table: &[Placement], found: &Violation) -> Value {
    let line = describe(school, table, found.rule);
    json!({ "tur": line.kind, "no": line.id, "metin": line.text, "yer": found.slot })
}

/// Programın kurala uymayan yerleri ve kusurları.
#[unsafe(no_mangle)]
extern "C" fn denetle() {
    answer(|session| {
        let school = ready(&session.school)?;
        let table = table(school)?;
        let found: Vec<Value> = violations(school, &table).iter().map(|found| violation(school, &table, found)).collect();
        Ok(json!({ "ihlaller": found, "kusurlar": faults(school, &table, &[]) }))
    });
}

/// Programdaki `moving` numaralı blok nerelere konabilir ve her birinde hangi kurallar yeni bozulur.
#[unsafe(no_mangle)]
extern "C" fn yerler(moving: usize) {
    answer(|session| {
        let school = ready(&session.school)?;
        let mut table = table(school)?;
        let own = *table.get(moving).ok_or_else(|| pick(&session.school, "There is no such block.", "Böyle bir blok yok."))?;
        let before = violations(school, &table);
        let mut places = Vec::new();
        for slot in (0..school.slots()).filter(|&slot| school.fits(slot, own.len)) {
            table[moving].slot = slot;
            let fresh = violations(school, &table).into_iter().filter(|found| !before.contains(found));
            let fresh: Vec<Value> = fresh.map(|found| violation(school, &table, &found)).collect();
            places.push(json!({ "yer": slot, "engeller": fresh }));
        }
        Ok(Value::Array(places))
    });
}

/// Aramayı kurar. Girdi önceki programdır: kilitli bloklar yerinde kalır, ötekiler az oynatılır. Boş olabilir.
#[unsafe(no_mangle)]
extern "C" fn kur(seed: u32) {
    answer(|session| {
        let school = ready(&session.school)?;
        let before = table(school)?;
        session.locked = before.iter().copied().filter(|block| block.locked).collect();
        session.explanation = None;
        session.told = 0;
        if shortage(school).is_some() {
            session.search = None;
            return Ok(json!({ "durum": "yok" }));
        }
        session.search = Some(Search::new(school.clone(), &session.locked, &before, u64::from(seed)));
        Ok(json!({ "durum": "araniyor" }))
    });
}

/// Bir süre arar. Program yalnızca değiştiyse yazılır.
#[unsafe(no_mangle)]
extern "C" fn adim(budget: u32) {
    answer(|session| {
        let search = session.search.as_mut().ok_or_else(|| pick(&session.school, "Set up the search first.", "Önce arama kurulmalı."))?;
        let before = search.table.clone();
        let state = match search.step(u64::from(budget)) {
            State::Looking => "araniyor",
            State::Improving => "iyilesiyor",
            State::Best => "bitti",
            State::Impossible => "yok",
        };
        if before == search.table {
            return Ok(json!({ "durum": state }));
        }
        let locked = &session.locked;
        let mut table = search.table.clone();
        table.iter_mut().for_each(|block| block.locked = locked.iter().any(|lock| lock.same_place(block)));
        Ok(json!({ "durum": state, "program": table, "kusurlar": search.faults }))
    });
}

/// Program neden çıkmıyor. Bulunamazsa `null`.
#[unsafe(no_mangle)]
extern "C" fn neden(budget: u32) {
    answer(|session| {
        let school = ready(&session.school)?;
        session.explanation = Explanation::find(school, &session.locked, u64::from(budget));
        let Some(found) = &session.explanation else { return Ok(Value::Null) };
        let rules: Vec<_> = found.rules.iter().map(|&rule| describe(school, &session.locked, rule)).collect();
        Ok(json!({ "baslik": found.headline, "kurallar": rules, "tam": found.exact }))
    });
}

/// Sıradaki kuralı dener. `surer` yanlışsa denenecek kural kalmamıştır.
#[unsafe(no_mangle)]
extern "C" fn oneri(budget: u32) {
    answer(|session| {
        let school = ready(&session.school)?;
        let found =
            session.explanation.as_mut().ok_or_else(|| pick(&session.school, "Ask for the reason first.", "Önce neden sorulmalı."))?;
        let more = found.next_relief(u64::from(budget));
        let fresh: Vec<_> = found.relief[session.told..].iter().map(|&rule| describe(school, &session.locked, rule)).collect();
        session.told = found.relief.len();
        Ok(json!({ "surer": more, "oneriler": fresh }))
    });
}
