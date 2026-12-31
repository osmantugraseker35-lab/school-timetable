//! Önce kurallara uyan bir program bulur, sonra bir parçasını söküp daha iyisini arayarak iyileştirir.

use std::collections::HashSet;

use crate::check::{Faults, faults, teacher_faults};
use crate::encode::Encoding;
use crate::rng::Rng;
use crate::sat::{Lit, Outcome};
use crate::school::{Placement, School};

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum State {
    /// Henüz program yok.
    Looking,
    /// Program var, daha iyisi aranıyor.
    Improving,
    /// Daha iyisi yok.
    Best,
    /// Kurallar birlikte sağlanamıyor.
    Impossible,
}

pub struct Search {
    school: School,
    encoding: Encoding,
    before: Vec<Placement>,
    /// İlk program aranırken önceki yerinde kalması istenen bloklar.
    staying: Vec<Lit>,
    rng: Rng,
    pub state: State,
    pub table: Vec<Placement>,
    pub faults: Faults,
    /// Sökme biçimlerinin büyüklüğü. Hepsi denenip bir şey çıkmıyorsa büyür, süre yetmiyorsa küçülür.
    sizes: [f64; KINDS],
    round: usize,
}

const KINDS: usize = 4;

impl Search {
    pub fn new(school: School, locked: &[Placement], before: &[Placement], seed: u64) -> Search {
        let before = known(&school, before);
        let encoding = Encoding::solve(&school, locked, &before);
        let staying = before.iter().filter_map(|&block| encoding.lit(block)).collect();
        Search {
            school,
            encoding,
            before,
            staying,
            rng: Rng::new(seed),
            state: State::Looking,
            table: Vec::new(),
            faults: Faults::default(),
            sizes: [2.0, 3.0, 2.0, 3.0],
            round: 0,
        }
    }

    pub fn school(&self) -> &School {
        &self.school
    }

    pub fn conflicts(&self) -> u64 {
        self.encoding.solver.conflicts
    }

    /// En çok `budget` çakışmalık iş yapar.
    pub fn step(&mut self, budget: u64) -> State {
        match self.state {
            State::Looking => self.look(budget),
            State::Improving => self.improve(budget),
            State::Best | State::Impossible => {}
        }
        self.state
    }

    fn look(&mut self, budget: u64) {
        match self.encoding.solver.solve(&self.staying, budget) {
            Outcome::Sat => self.accept(),
            Outcome::Unsat if self.encoding.solver.core.is_empty() => self.state = State::Impossible,
            // Birlikte yerinde kalamayan bloklar serbest bırakılır, gerisi durur.
            Outcome::Unsat => self.staying.retain(|lit| !self.encoding.solver.core.contains(lit)),
            Outcome::Unknown => {
                self.rng.shuffle(&mut self.staying);
                self.staying.truncate(self.staying.len() * 3 / 4);
            }
        }
    }

    fn accept(&mut self) {
        self.table = self.encoding.table();
        self.faults = faults(&self.school, &self.table, &self.before);
        let cost = self.faults.cost();
        if cost <= self.encoding.offset {
            self.state = State::Best;
            return;
        }
        self.state = State::Improving;
        self.encoding.below(cost);
        for &(_, lit) in &self.encoding.starts {
            let own = self.encoding.solver.is_true(lit);
            self.encoding.solver.prefer(if own { lit } else { !lit });
        }
    }

    fn improve(&mut self, budget: u64) {
        self.round += 1;
        let kind = self.round % (KINDS + 1);
        // Arada bir hiçbir şey sabitlenmez: küçük okullarda en iyi olduğunu bu kanıtlar.
        let fixed = if kind == KINDS { Vec::new() } else { self.keep(kind) };
        let outcome = self.encoding.solver.solve(&fixed, budget);
        let size = self.sizes.get_mut(kind);
        match outcome {
            Outcome::Sat => self.accept(),
            Outcome::Unsat if self.encoding.solver.core.is_empty() => self.state = State::Best,
            Outcome::Unsat => {
                if let Some(size) = size {
                    *size *= 1.05;
                }
            }
            Outcome::Unknown => {
                if let Some(size) = size {
                    *size = (*size * 0.9).max(1.0);
                }
            }
        }
    }

    /// Yerinde bırakılacak bloklar.
    fn keep(&mut self, kind: usize) -> Vec<Lit> {
        let size = self.sizes[kind] as usize + usize::from(self.rng.chance((self.sizes[kind].fract() * 100.0) as usize));
        let (school, rng) = (&self.school, &mut self.rng);
        let mut days: Vec<usize> = (0..school.days).collect();
        rng.shuffle(&mut days);

        // Kusuru çok olan öğretmenin, yeri değişmiş dersi olan sınıfın seçilme olasılığı da çoktur.
        let mut teachers = Vec::new();
        for id in 0..school.teachers.len() {
            let cost = teacher_faults(school, &self.table, id).cost();
            teachers.extend(std::iter::repeat_n(id, cost as usize));
        }
        let mut classes: Vec<usize> = (0..school.classes.len()).collect();
        for block in &self.table {
            let course = &school.courses[block.course];
            let cost = course.unwanted(block) * Faults::MISPLACED as usize;
            course.teachers.iter().for_each(|&teacher| teachers.extend(std::iter::repeat_n(teacher, cost)));
            course.classes.iter().for_each(|&class| classes.extend(std::iter::repeat_n(class, cost)));
        }
        if !self.before.is_empty() {
            for block in self.table.iter().filter(|block| !self.before.iter().any(|old| old.same_place(block))) {
                let course = &school.courses[block.course];
                course.teachers.iter().for_each(|&teacher| teachers.extend([teacher; Faults::MOVED as usize]));
                course.classes.iter().for_each(|&class| classes.extend([class; Faults::MOVED as usize]));
            }
        }
        if teachers.is_empty() {
            teachers.extend(0..school.teachers.len());
        }
        let mut teachers = draw_order(rng, teachers);

        let mut classes = draw_order(rng, classes);

        let free: Box<dyn Fn(&Placement) -> bool> = match kind {
            // Bir öğretmenin derslerine giren sınıflar, birkaç günlüğüne.
            0 => {
                days.truncate(size.max(2));
                let own: Vec<usize> = teachers.iter().take(1).flat_map(|&teacher| school.teachers[teacher].courses.clone()).collect();
                let near: Vec<usize> = own.iter().flat_map(|&course| school.courses[course].classes.clone()).collect();
                Box::new(move |block| {
                    days.contains(&school.day_of(block.slot))
                        && school.courses[block.course].classes.iter().any(|class| near.contains(class))
                })
            }
            // Birkaç sınıfın bütün haftası.
            1 => {
                classes.truncate(size.max(1));
                Box::new(move |block| school.courses[block.course].classes.iter().any(|class| classes.contains(class)))
            }
            // Bütün okulun birkaç günü.
            2 => {
                days.truncate(size.max(1));
                Box::new(move |block| days.contains(&school.day_of(block.slot)))
            }
            // Birkaç öğretmenin bütün dersleri ve yer açılsın diye bir iki sınıf.
            _ => {
                teachers.truncate(size.max(1));
                classes.truncate(2);
                Box::new(move |block| {
                    let course = &school.courses[block.course];
                    course.teachers.iter().any(|teacher| teachers.contains(teacher))
                        || course.classes.iter().any(|class| classes.contains(class))
                })
            }
        };
        self.table.iter().filter(|block| !free(block)).filter_map(|&block| self.encoding.lit(block)).collect()
    }
}

/// Önceki programdan bu okulda hâlâ karşılığı olan bloklar. Dersin saati azalmışsa fazlası sayılmaz.
fn known(school: &School, before: &[Placement]) -> Vec<Placement> {
    let mut known: Vec<Placement> = Vec::new();
    for block in before {
        let same = known.iter().filter(|other| (other.course, other.len) == (block.course, block.len)).count();
        let wanted = school.courses[block.course].blocks.iter().filter(|&&len| len == block.len).count();
        if same < wanted && !known.iter().any(|other| other.same_place(block)) {
            known.push(*block);
        }
    }
    known
}

/// Torbadan çekiliş sırası. Torbada çok kez bulunan öne düşer, sonuçta herkes bir kez geçer.
fn draw_order(rng: &mut Rng, mut bag: Vec<usize>) -> Vec<usize> {
    rng.shuffle(&mut bag);
    let mut seen = HashSet::new();
    bag.retain(|&id| seen.insert(id));
    bag
}
