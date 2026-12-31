//! Kuralları SAT'a çevirir.
//!
//! Temel değişken "bu dersin şu boydaki bloklarından biri bu saatte başlıyor". Aynı boydaki bloklar
//! birbirinden ayırt edilmez, yoksa çözücü aynı programı sıra değiştirerek defalarca dener.

use std::collections::HashMap;

use crate::check::{Faults, Rule};
use crate::sat::{Lit, Solver};
use crate::school::{Placement, School, Slot};

pub struct Encoding {
    pub solver: Solver,
    pub starts: Vec<(Placement, Lit)>,
    index: HashMap<(usize, usize, Slot), Lit>,
    objective: usize,
    /// Amaçta görünmeyen, kaçınılmaz maliyet.
    pub offset: u64,
    /// Yalnızca `explain` ile: kural ve onu açan değişken.
    pub guards: Vec<(Rule, Lit)>,
    guarded: bool,
}

impl Encoding {
    /// Çözmek için: kurallar koşulsuzdur, kapalı saatler için değişken bile açılmaz.
    pub fn solve(school: &School, locked: &[Placement], before: &[Placement]) -> Encoding {
        Encoding::build(school, locked, before, false)
    }

    /// Nedenini bulmak için: her kural kendi değişkeni doğruysa geçerlidir.
    pub fn explain(school: &School, locked: &[Placement]) -> Encoding {
        Encoding::build(school, locked, &[], true)
    }

    pub fn lit(&self, block: Placement) -> Option<Lit> {
        self.index.get(&(block.course, block.len, block.slot)).copied()
    }

    /// Bundan sonra yalnızca maliyeti `cost`un altındaki programlar aranır.
    pub fn below(&mut self, cost: u64) {
        self.solver.tighten(self.objective, cost - 1 - self.offset);
    }

    pub fn table(&self) -> Vec<Placement> {
        self.starts.iter().filter(|(_, lit)| self.solver.is_true(*lit)).map(|&(block, _)| block).collect()
    }

    fn guard(&mut self, rule: Rule) -> Option<Lit> {
        if !self.guarded {
            return None;
        }
        if let Some(&(_, lit)) = self.guards.iter().find(|(known, _)| *known == rule) {
            return Some(lit);
        }
        let lit = self.solver.new_var();
        self.guards.push((rule, lit));
        Some(lit)
    }

    fn clause(&mut self, rule: Rule, lits: &[Lit]) {
        match self.guard(rule) {
            None => self.solver.add_clause(lits),
            Some(guard) => self.solver.add_clause(&[lits, &[!guard]].concat()),
        }
    }

    fn at_most(&mut self, rule: Rule, lits: &[Lit], bound: usize) {
        if lits.len() <= bound {
            return;
        }
        let mut terms: Vec<(Lit, u32)> = lits.iter().map(|&lit| (lit, 1)).collect();
        match self.guard(rule) {
            None => self.solver.add_sum(terms, bound as u64),
            Some(guard) => {
                terms.push((guard, (lits.len() - bound) as u32));
                self.solver.add_sum(terms, lits.len() as u64)
            }
        };
    }

    fn at_least(&mut self, rule: Rule, lits: &[Lit], bound: usize) {
        if bound == 1 || lits.len() < bound {
            self.clause(rule, if bound == 1 { lits } else { &[] });
        } else {
            let negated: Vec<Lit> = lits.iter().map(|&lit| !lit).collect();
            self.at_most(rule, &negated, lits.len() - bound);
        }
    }

    /// `courses`in bütün saatleri `busy` yerlerine sığmalı. Öteki kurallardan zaten çıkar, ama çözücü bunu
    /// kendi başına göremez: 20 yere 21 ders koymanın bütün yollarını dener.
    fn enough_room(&mut self, school: &School, rule: Rule, courses: &[usize], busy: &[Lit], each: usize) {
        let load = school.load(courses);
        let mut terms: Vec<(Lit, u32)> = busy.iter().map(|&lit| (!lit, 1)).collect();
        let room = busy.len() * each;
        match self.guard(rule) {
            None if load > room => self.solver.add_clause(&[]),
            None if each == 1 => {
                self.solver.add_sum(terms, (room - load) as u64);
            }
            None => {}
            Some(guard) => {
                if each > 1 {
                    terms.clear();
                }
                for &course in courses {
                    let placed = self.guard(Rule::Placed(course)).expect("korumalı kipte her kuralın değişkeni var");
                    terms.push((placed, school.courses[course].total() as u32));
                }
                terms.push((guard, load as u32));
                self.solver.add_sum(terms, (room + load) as u64);
            }
        }
    }

    fn build(school: &School, locked: &[Placement], before: &[Placement], guarded: bool) -> Encoding {
        let mut made = Encoding {
            solver: Solver::new(),
            starts: Vec::new(),
            index: HashMap::new(),
            objective: 0,
            offset: 0,
            guards: Vec::new(),
            guarded,
        };
        made.courses(school);
        for (id, &block) in locked.iter().enumerate() {
            let lit = made.lit(block);
            made.clause(Rule::Locked(id), lit.as_slice());
        }

        let mut costs = Vec::new();
        let mut teaching = vec![Vec::new(); school.slots()];
        for (id, teacher) in school.teachers.iter().enumerate() {
            let busy = made.occupancy(school, &teacher.courses, &teacher.open, Rule::Teacher(id), Rule::TeacherClosed(id));
            for (slot, &lit) in busy.iter().enumerate() {
                teaching[slot].extend(lit);
                if let Some(lit) = lit.filter(|_| teacher.avoided[slot] && !guarded) {
                    costs.push((lit, Faults::AVOIDED));
                }
            }
            let mut days = Vec::new();
            for day in 0..school.days {
                let hours: Vec<Lit> = busy[school.day(day)].iter().copied().flatten().collect();
                if let Some(most) = teacher.daily {
                    made.at_most(Rule::TeacherDaily(id), &hours, most);
                }
                if teacher.free_days > 0 {
                    let comes = made.solver.new_var();
                    hours.iter().for_each(|&hour| made.solver.add_clause(&[!hour, comes]));
                    days.push(comes);
                }
                if !guarded {
                    made.day_faults(&busy[school.day(day)], &mut costs);
                }
            }
            if teacher.free_days > 0 {
                made.at_most(Rule::TeacherFree(id), &days, school.days.saturating_sub(teacher.free_days));
            }
        }

        let mut learning = vec![Vec::new(); school.slots()];
        for (id, class) in school.classes.iter().enumerate() {
            let busy = made.occupancy(school, &class.courses, &class.open, Rule::Class(id), Rule::ClassClosed(id));
            for day in 0..school.days {
                let open: Vec<Slot> = school.day(day).filter(|&slot| class.open[slot]).collect();
                for pair in open.windows(2) {
                    let Some(later) = busy[pair[1]] else { continue };
                    let lits: Vec<Lit> = [Some(!later), busy[pair[0]]].into_iter().flatten().collect();
                    made.clause(Rule::ClassGap(id), &lits);
                }
            }
            busy.iter().enumerate().for_each(|(slot, &lit)| learning[slot].extend(lit));
        }

        for (id, room) in school.rooms.iter().enumerate() {
            let covering = made.covering(school, &room.courses);
            covering.iter().for_each(|lits| made.at_most(Rule::Room(id), lits, room.count));
            let slots: Vec<Lit> = (0..school.slots()).map(|_| made.solver.new_var()).collect();
            if room.count > 0 {
                made.enough_room(school, Rule::Room(id), &room.courses, &slots, room.count);
            }
        }

        if !guarded {
            // Her dersin bir öğretmeni varsa o saatte derste olan sınıf sayısı, derste olan öğretmen sayısını aşamaz.
            if school.courses.iter().all(|course| course.classes.len() == 1 && !course.teachers.is_empty()) {
                for (classes, teachers) in learning.iter().zip(&teaching) {
                    let lits: Vec<Lit> = classes.iter().copied().chain(teachers.iter().map(|&lit| !lit)).collect();
                    made.solver.add_at_most(&lits, teachers.len());
                }
            }
            for &(block, lit) in &made.starts {
                let hours = school.courses[block.course].unwanted(&block) as u32;
                if hours > 0 {
                    costs.push((lit, hours * Faults::MISPLACED));
                }
            }
            made.stay(school, before, &mut costs);
            let most = costs.iter().map(|&(_, weight)| u64::from(weight)).sum();
            made.objective = made.solver.add_sum(costs, most);
        }
        made
    }

    fn courses(&mut self, school: &School) {
        for (id, course) in school.courses.iter().enumerate() {
            let mut by_day = vec![Vec::new(); school.days];
            for (len, count) in course.lengths() {
                let mut lits = Vec::new();
                for slot in (0..school.slots()).filter(|&slot| school.fits(slot, len)) {
                    let block = Placement { course: id, slot, len, locked: false };
                    let open = |slot: Slot| {
                        course.classes.iter().all(|&class| school.classes[class].open[slot])
                            && course.teachers.iter().all(|&teacher| school.teachers[teacher].open[slot])
                    };
                    if !self.guarded && !block.slots().all(open) {
                        continue;
                    }
                    let lit = self.solver.new_var();
                    self.starts.push((block, lit));
                    self.index.insert((id, len, slot), lit);
                    lits.push(lit);
                    by_day[school.day_of(slot)].push(lit);
                }
                self.at_least(Rule::Placed(id), &lits, count);
                self.solver.add_at_most(&lits, count);
            }
            if course.blocks.len() > 1 {
                by_day.iter().for_each(|lits| self.at_most(Rule::Spread(id), lits, 1));
            }
        }
    }

    /// Her saat için, o saati kaplayan bloklar.
    fn covering(&self, school: &School, courses: &[usize]) -> Vec<Vec<Lit>> {
        let mut covering = vec![Vec::new(); school.slots()];
        for &(block, lit) in &self.starts {
            if courses.contains(&block.course) {
                block.slots().for_each(|slot| covering[slot].push(lit));
            }
        }
        covering
    }

    /// Bir öğretmenin ya da sınıfın hangi saatlerde dolu olduğu. Hiç dolamayacak saat `None`dır.
    fn occupancy(&mut self, school: &School, courses: &[usize], open: &[bool], single: Rule, closed: Rule) -> Vec<Option<Lit>> {
        let covering = self.covering(school, courses);
        let mut busy = vec![None; school.slots()];
        for (slot, lits) in covering.iter().enumerate().filter(|(_, lits)| !lits.is_empty()) {
            let lit = self.solver.new_var();
            busy[slot] = Some(lit);
            self.at_most(single, lits, 1);
            lits.iter().for_each(|&block| self.solver.add_clause(&[!block, lit]));
            self.solver.add_clause(&[lits.as_slice(), &[!lit]].concat());
            if !open[slot] {
                self.clause(closed, &[!lit]);
            }
        }
        let slots: Vec<Lit> = busy.iter().copied().flatten().collect();
        self.enough_room(school, single, courses, &slots, 1);
        busy
    }

    /// Öğretmenin bir günündeki boş saatler ve tek ders için gelmesi.
    fn day_faults(&mut self, busy: &[Option<Lit>], costs: &mut Vec<(Lit, u32)>) {
        if busy.iter().flatten().count() == 0 {
            return;
        }
        // `earlier[h]`: h'den önce ders var. `later[h]`: h'den sonra ders var.
        let earlier = self.running(busy.iter().copied());
        let mut later = self.running(busy.iter().rev().copied());
        later.reverse();
        for hour in 0..busy.len() {
            if let (Some(earlier), Some(later)) = (earlier[hour], later[hour]) {
                let gap = self.solver.new_var();
                let lits: Vec<Lit> = [Some(!earlier), Some(!later), busy[hour], Some(gap)].into_iter().flatten().collect();
                self.solver.add_clause(&lits);
                costs.push((gap, Faults::GAP));
            }
        }
        let lone = self.solver.new_var();
        for hour in 0..busy.len() {
            if let Some(own) = busy[hour] {
                let lits: Vec<Lit> = [Some(!own), earlier[hour], later[hour], Some(lone)].into_iter().flatten().collect();
                self.solver.add_clause(&lits);
            }
        }
        costs.push((lone, Faults::LONE));
    }

    fn running(&mut self, busy: impl Iterator<Item = Option<Lit>>) -> Vec<Option<Lit>> {
        let mut seen: Option<Lit> = None;
        busy.map(|now| {
            let before = seen;
            if let Some(now) = now {
                let next = self.solver.new_var();
                self.solver.add_clause(&[!now, next]);
                let mut either = vec![!next, now];
                if let Some(before) = before {
                    self.solver.add_clause(&[!before, next]);
                    either.push(before);
                }
                self.solver.add_clause(&either);
                seen = Some(next);
            }
            before
        })
        .collect()
    }

    fn stay(&mut self, school: &School, before: &[Placement], costs: &mut Vec<(Lit, u32)>) {
        if before.is_empty() {
            return;
        }
        let blocks: usize = school.courses.iter().map(|course| course.blocks.len()).sum();
        let mut kept: Vec<Lit> = before.iter().filter_map(|&block| self.lit(block)).collect();
        kept.sort_unstable();
        kept.dedup();
        for &lit in &kept {
            self.solver.prefer(lit);
            costs.push((!lit, Faults::MOVED));
        }
        self.offset = (blocks.saturating_sub(kept.len()) as u64) * u64::from(Faults::MOVED);
    }
}
