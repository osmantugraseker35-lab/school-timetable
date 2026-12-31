//! Hazır bir programı kurallara göre denetler. Çözücünün kodlamasını kullanmaz, onu da bu sınar.

use serde::Serialize;

use crate::school::{Placement, School, Slot};

/// Çözüm aranırken uyulması gereken kurallar.
#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord, Hash)]
pub enum Rule {
    /// Dersin bütün blokları yerleşir.
    Placed(usize),
    /// Dersin blokları ayrı günlerdedir.
    Spread(usize),
    /// Öğretmen aynı anda tek derstedir.
    Teacher(usize),
    TeacherClosed(usize),
    TeacherDaily(usize),
    TeacherFree(usize),
    /// Sınıf aynı anda tek dersi görür.
    Class(usize),
    ClassClosed(usize),
    /// Sınıfın dersleri arasında boş saat kalmaz.
    ClassGap(usize),
    Room(usize),
    /// Kilitli blok yerinde durur. Sayı kilitlerin sırasıdır.
    Locked(usize),
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Violation {
    pub rule: Rule,
    pub slot: Option<Slot>,
}

pub fn violations(school: &School, table: &[Placement]) -> Vec<Violation> {
    let mut found = Vec::new();
    let mut add = |rule, slot| found.push(Violation { rule, slot });

    for (id, course) in school.courses.iter().enumerate() {
        let own: Vec<&Placement> = table.iter().filter(|block| block.course == id).collect();
        let mut blocks: Vec<usize> = own.iter().map(|block| block.len).collect();
        blocks.sort_unstable_by(|a, b| b.cmp(a));
        if blocks != course.blocks || own.iter().any(|block| !school.fits(block.slot, block.len)) {
            add(Rule::Placed(id), None);
        }
        for (i, block) in own.iter().enumerate() {
            if own[..i].iter().any(|other| school.day_of(other.slot) == school.day_of(block.slot)) {
                add(Rule::Spread(id), Some(block.slot));
            }
        }
    }

    for slot in 0..school.slots() {
        let now: Vec<usize> = table.iter().filter(|block| block.covers(slot)).map(|block| block.course).collect();
        for (id, teacher) in school.teachers.iter().enumerate() {
            let lessons = now.iter().filter(|&&course| school.courses[course].teachers.contains(&id)).count();
            if lessons > 1 {
                add(Rule::Teacher(id), Some(slot));
            }
            if lessons > 0 && !teacher.open[slot] {
                add(Rule::TeacherClosed(id), Some(slot));
            }
        }
        for (id, class) in school.classes.iter().enumerate() {
            let lessons = now.iter().filter(|&&course| school.courses[course].classes.contains(&id)).count();
            if lessons > 1 {
                add(Rule::Class(id), Some(slot));
            }
            if lessons > 0 && !class.open[slot] {
                add(Rule::ClassClosed(id), Some(slot));
            }
        }
        for (id, room) in school.rooms.iter().enumerate() {
            if now.iter().filter(|&&course| school.courses[course].room == Some(id)).count() > room.count {
                add(Rule::Room(id), Some(slot));
            }
        }
    }

    for (id, teacher) in school.teachers.iter().enumerate() {
        let days = busy_by_day(school, table, |course| school.courses[course].teachers.contains(&id));
        if days.iter().filter(|busy| !busy.contains(&true)).count() < teacher.free_days {
            add(Rule::TeacherFree(id), None);
        }
        for (day, busy) in days.iter().enumerate() {
            if teacher.daily.is_some_and(|most| busy.iter().filter(|&&busy| busy).count() > most) {
                add(Rule::TeacherDaily(id), Some(school.day(day).start));
            }
        }
    }
    for (id, class) in school.classes.iter().enumerate() {
        for (day, busy) in busy_by_day(school, table, |course| school.courses[course].classes.contains(&id)).iter().enumerate() {
            let open = &class.open[school.day(day)];
            // Kapalı saate konan ders ayrı bir ihlaldir, boşluk sayımına karışmaz.
            let last = (0..busy.len()).rfind(|&hour| busy[hour] && open[hour]).unwrap_or(0);
            if let Some(gap) = (0..last).find(|&hour| open[hour] && !busy[hour]) {
                add(Rule::ClassGap(id), Some(school.day(day).start + gap));
            }
        }
    }
    found
}

fn busy_by_day(school: &School, table: &[Placement], own: impl Fn(usize) -> bool) -> Vec<Vec<bool>> {
    let mut busy = vec![vec![false; school.hours]; school.days];
    for block in table.iter().filter(|block| own(block.course)) {
        for slot in block.slots() {
            busy[school.day_of(slot)][slot % school.hours] = true;
        }
    }
    busy
}

/// Programın kusurları. Az olması istenir ama kural değildir.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize)]
pub struct Faults {
    /// Öğretmenlerin iki dersi arasında boş kalan saatler.
    #[serde(rename = "pencere")]
    pub gaps: usize,
    /// Öğretmenin tek saat için okula geldiği günler.
    #[serde(rename = "tekDers")]
    pub lone: usize,
    /// Öğretmenin istemediği saate konan dersler.
    #[serde(rename = "istenmeyen")]
    pub avoided: usize,
    /// Derslerin istenmediği saatlere konan saatleri.
    #[serde(rename = "dersYeri")]
    pub misplaced: usize,
    /// Önceki programdan farklı yere konan bloklar.
    #[serde(rename = "tasinan")]
    pub moved: usize,
}

impl Faults {
    pub const GAP: u32 = 2;
    pub const LONE: u32 = 1;
    pub const AVOIDED: u32 = 3;
    pub const MISPLACED: u32 = 2;
    /// Bir dersi oynatmak ancak on saatlik boşluğu kapatıyorsa değer.
    pub const MOVED: u32 = 20;

    pub fn cost(self) -> u64 {
        [
            (self.gaps, Self::GAP),
            (self.lone, Self::LONE),
            (self.avoided, Self::AVOIDED),
            (self.misplaced, Self::MISPLACED),
            (self.moved, Self::MOVED),
        ]
        .iter()
        .map(|&(count, weight)| count as u64 * u64::from(weight))
        .sum()
    }
}

/// `before` boşsa taşınan blok sayılmaz.
pub fn faults(school: &School, table: &[Placement], before: &[Placement]) -> Faults {
    let mut faults = Faults::default();
    for teacher in 0..school.teachers.len() {
        faults = add(faults, teacher_faults(school, table, teacher));
    }
    faults.misplaced = table.iter().map(|block| school.courses[block.course].unwanted(block)).sum();
    if !before.is_empty() {
        faults.moved = table.iter().filter(|block| !before.iter().any(|old| old.same_place(block))).count();
    }
    faults
}

pub fn teacher_faults(school: &School, table: &[Placement], teacher: usize) -> Faults {
    let mut faults = Faults::default();
    let days = busy_by_day(school, table, |course| school.courses[course].teachers.contains(&teacher));
    for (day, busy) in days.iter().enumerate() {
        let hours = busy.iter().filter(|&&busy| busy).count();
        let (Some(first), Some(last)) = (busy.iter().position(|&busy| busy), busy.iter().rposition(|&busy| busy)) else { continue };
        faults.gaps += last + 1 - first - hours;
        faults.lone += usize::from(hours == 1);
        let avoided = &school.teachers[teacher].avoided[school.day(day)];
        faults.avoided += busy.iter().zip(avoided).filter(|&(&busy, &avoided)| busy && avoided).count();
    }
    faults
}

fn add(a: Faults, b: Faults) -> Faults {
    Faults {
        gaps: a.gaps + b.gaps,
        lone: a.lone + b.lone,
        avoided: a.avoided + b.avoided,
        misplaced: a.misplaced + b.misplaced,
        moved: a.moved + b.moved,
    }
}
