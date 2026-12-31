//! Program neden çıkmıyor?
//!
//! Önce sayarak görülen nedenlere bakılır. Bunlardan biri yoksa kurallar tek tek çıkarılarak birlikte
//! sağlanamayan en küçük küme bulunur.

use serde::Serialize;

use crate::check::Rule;
use crate::count::shortage;
use crate::encode::Encoding;
use crate::sat::{Lit, Outcome};
use crate::school::{Placement, School, many, say};

pub struct Explanation {
    /// Sayarak bulunan nedenin tek cümlelik özeti.
    pub headline: Option<String>,
    /// Birlikte sağlanamayan kurallar.
    pub rules: Vec<Rule>,
    /// Hiçbiri çıkarılamıyor: hak yetmediği için fazladan kalan yok. Özet varsa liste zaten geniş tutulur.
    pub exact: bool,
    /// Tek başına kaldırılınca program çıktığı görülen kurallar. `next_relief` doldurur.
    pub relief: Vec<Rule>,
    trial: Trial,
    /// Denenecek kurallar ve daha önce hak yetmediği için ikinci kez mi denendikleri.
    untried: Vec<(Rule, bool)>,
}

#[derive(Clone, Debug, Serialize)]
pub struct Line {
    #[serde(rename = "tur")]
    pub kind: &'static str,
    #[serde(rename = "no")]
    pub id: usize,
    #[serde(rename = "metin")]
    pub text: String,
}

struct Trial {
    encoding: Encoding,
    every: Vec<Rule>,
}

impl Trial {
    fn run(&mut self, keep: impl Fn(Rule) -> bool, budget: u64) -> (Outcome, Vec<Rule>) {
        let guards = &self.encoding.guards;
        let lits: Vec<Lit> = guards.iter().filter(|(rule, _)| keep(*rule)).map(|&(_, lit)| lit).collect();
        let outcome = self.encoding.solver.solve(&lits, budget);
        let core = &self.encoding.solver.core;
        (outcome, guards.iter().filter(|(_, lit)| core.contains(lit)).map(|&(rule, _)| rule).collect())
    }
}

impl Explanation {
    /// Kurallar sağlanabiliyorsa ya da `budget` çakışmada karar verilemediyse `None`.
    pub fn find(school: &School, locked: &[Placement], budget: u64) -> Option<Explanation> {
        let encoding = Encoding::explain(school, locked);
        let every = encoding.guards.iter().map(|&(rule, _)| rule).collect();
        let mut trial = Trial { encoding, every };
        let (headline, mut rules, mut exact) = match shortage(school) {
            Some(found) => (Some(found.text), found.rules, true),
            None => match trial.run(|_| true, budget) {
                (Outcome::Unsat, core) => (None, core, true),
                _ => return None,
            },
        };

        // Az dersle anlatılan neden daha kolay okunur, önce dersler elenir.
        rules.sort_by_key(|rule| !matches!(rule, Rule::Placed(_)));
        let mut at = 0;
        while at < rules.len() && headline.is_none() {
            let tried = rules[at];
            match trial.run(|rule| rule != tried && rules.contains(&rule), budget / 20) {
                // Çekirdek daha önce bakılmış bir kuralı elemez, onlar zaten gerekliydi.
                (Outcome::Unsat, core) => rules.retain(|rule| core.contains(rule)),
                (Outcome::Sat, _) => at += 1,
                (Outcome::Unknown, _) => {
                    exact = false;
                    at += 1;
                }
            }
        }
        rules.sort_unstable();

        // Kimse aynı anda iki yerde olamaz, onlar önerilmez. Dersin kendisini kaldırmak en son çaredir.
        let mut untried: Vec<(Rule, bool)> =
            rules.iter().filter(|rule| !matches!(rule, Rule::Teacher(_) | Rule::Class(_))).map(|&rule| (rule, false)).collect();
        untried.sort_by_key(|(rule, _)| !matches!(rule, Rule::Placed(_)));
        Some(Explanation { headline, rules, exact, relief: Vec::new(), trial, untried })
    }

    /// Sıradaki kural kaldırılınca program çıkıyor mu, dener. Denenecek kural kalmadıysa `false`.
    pub fn next_relief(&mut self, budget: u64) -> bool {
        while let Some((rule, again)) = self.untried.pop() {
            // Kodlamaya hiç girmemiş kural (kapalı saati olmayan öğretmen gibi) kaldırılamaz.
            if !self.trial.every.contains(&rule) {
                continue;
            }
            match self.trial.run(|other| other != rule, if again { budget * 10 } else { budget }).0 {
                Outcome::Sat => self.relief.push(rule),
                Outcome::Unknown if !again => self.untried.insert(0, (rule, true)),
                _ => {}
            }
            return true;
        }
        false
    }
}

/// Kuralın okunur hâli.
pub fn describe(school: &School, locked: &[Placement], rule: Rule) -> Line {
    let en = school.english;
    let closed = |verb: [&str; 2], open: &[bool]| {
        let text = spans(school, open);
        let verb = verb[usize::from(!en)];
        if text.is_empty() { say!(en, "open all week", "her saat açık") } else { format!("{verb}: {text}") }
    };
    let (kind, id, text) = match rule {
        Rule::Placed(id) => {
            let course = &school.courses[id];
            let teachers: Vec<&str> = course.teachers.iter().map(|&teacher| school.teachers[teacher].name.as_str()).collect();
            let blocks: Vec<String> = course.blocks.iter().map(usize::to_string).collect();
            let teachers = if teachers.is_empty() { String::new() } else { format!(", {}", teachers.join(", ")) };
            let name = school.course_name(id);
            ("ders", id, say!(en, "{name}: {} hours{teachers}", "{name}: {} saat{teachers}", blocks.join("+")))
        }
        Rule::Spread(id) => ("dagilim", id, say!(en, "{}: blocks on different days", "{}: blokları ayrı günlerde", school.course_name(id))),
        Rule::Teacher(id) => {
            ("ogretmen", id, say!(en, "{} teaches one lesson at a time", "{} aynı anda tek derste", school.teachers[id].name))
        }
        Rule::TeacherClosed(id) => {
            let teacher = &school.teachers[id];
            ("ogretmenKapali", id, format!("{} {}", teacher.name, closed(["unavailable", "gelemiyor"], &teacher.open)))
        }
        Rule::TeacherDaily(id) => {
            let (name, most) = (&school.teachers[id].name, school.teachers[id].daily.unwrap_or(0));
            (
                "gundeEnCok",
                id,
                say!(
                    en,
                    "{name}: at most {} a day",
                    "{name} günde en çok {} ders",
                    if en { many(most, "period") } else { most.to_string() }
                ),
            )
        }
        Rule::TeacherFree(id) => {
            let (name, free) = (&school.teachers[id].name, school.teachers[id].free_days);
            (
                "bosGun",
                id,
                say!(en, "{name}: {} a week", "{name} haftada {} gün boş", if en { many(free, "free day") } else { free.to_string() }),
            )
        }
        Rule::Class(id) => ("sinif", id, say!(en, "{} has one lesson at a time", "{} aynı anda tek derste", school.classes[id].name)),
        Rule::ClassClosed(id) => {
            let class = &school.classes[id];
            ("sinifKapali", id, format!("{} {}", class.name, closed(["closed", "kapalı"], &class.open)))
        }
        Rule::ClassGap(id) => {
            ("sinifBosluk", id, say!(en, "{} has no gaps between lessons", "{} arada boş saat kalmaz", school.classes[id].name))
        }
        Rule::Room(id) => {
            let (name, count) = (&school.rooms[id].name, school.rooms[id].count);
            (
                "derslik",
                id,
                say!(
                    en,
                    "{name}: at most {} at once",
                    "{name}: aynı anda en çok {} ders",
                    if en { many(count, "lesson") } else { count.to_string() }
                ),
            )
        }
        Rule::Locked(id) => {
            let block = locked[id];
            let (name, slot) = (school.course_name(block.course), school.slot_name(block.slot));
            ("kilit", id, say!(en, "{name} locked: {slot}", "{name} kilitli: {slot}"))
        }
    };
    Line { kind, id, text }
}

/// `Pazartesi bütün gün, Salı 1-2. ders`
fn spans(school: &School, open: &[bool]) -> String {
    let en = school.english;
    let mut parts = Vec::new();
    for day in 0..school.days {
        let open = &open[school.day(day)];
        let name = school.day_name(day);
        if open.iter().all(|&open| !open) {
            parts.push(say!(en, "{name} all day", "{name} bütün gün"));
            continue;
        }
        let mut hour = 0;
        while hour < open.len() {
            let len = open[hour..].iter().take_while(|&&open| !open).count();
            let (first, last) = (hour + 1, hour + len);
            match len {
                0 => {}
                1 => parts.push(say!(en, "{name} period {first}", "{name} {first}. ders")),
                _ => parts.push(say!(en, "{name} periods {first}-{last}", "{name} {first}-{last}. ders")),
            }
            hour += len.max(1);
        }
    }
    parts.join(", ")
}
