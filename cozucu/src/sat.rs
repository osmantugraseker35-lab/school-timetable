//! Çakışmalardan öğrenen SAT çözücü (CDCL).
//!
//! Yan tümcelerin yanında ağırlıklı toplam kısıtını (`Σ w·x ≤ sınır`) da doğrudan bilir. Ders programındaki
//! "aynı anda en çok bir ders" ya da "haftada en çok 20 saat" kuralları yan tümceye açılsa yüz binlerce satır tutar,
//! üstelik "20 yere 22 ders sığmaz" sonucu yan tümcelerle pratikte hiç bulunamaz.

use std::ops::Not;

#[derive(Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Hash, Debug)]
pub struct Lit(u32);

impl Lit {
    fn new(var: usize, positive: bool) -> Lit {
        Lit((var as u32) << 1 | u32::from(!positive))
    }

    pub fn var(self) -> usize {
        (self.0 >> 1) as usize
    }

    pub fn is_positive(self) -> bool {
        self.0 & 1 == 0
    }

    fn index(self) -> usize {
        self.0 as usize
    }
}

impl Not for Lit {
    type Output = Lit;

    fn not(self) -> Lit {
        Lit(self.0 ^ 1)
    }
}

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Outcome {
    Sat,
    Unsat,
    /// Çakışma hakkı bitti.
    Unknown,
}

#[derive(Clone, Copy, PartialEq, Eq)]
enum Reason {
    None,
    Clause(u32),
    Sum(u32),
}

struct Clause {
    start: u32,
    len: u32,
    /// Kaç ayrı karar düzeyine değdiği. Küçük olan işe yarar.
    glue: u32,
    learnt: bool,
    used: bool,
}

#[derive(Clone, Copy)]
struct Watch {
    clause: u32,
    /// Bu doğruysa yan tümceye bakmaya gerek yok.
    blocker: Lit,
}

struct Sum {
    /// Ağırlığa göre büyükten küçüğe.
    terms: Vec<(Lit, u32)>,
    bound: u64,
    /// İşlenmiş doğru terimlerin toplamı.
    total: u64,
}

#[derive(Default)]
pub struct Solver {
    values: Vec<i8>,
    levels: Vec<u32>,
    positions: Vec<u32>,
    reasons: Vec<Reason>,
    phases: Vec<bool>,

    arena: Vec<Lit>,
    clauses: Vec<Clause>,
    watches: Vec<Vec<Watch>>,
    sums: Vec<Sum>,
    occurs: Vec<Vec<(u32, u32)>>,

    trail: Vec<Lit>,
    limits: Vec<usize>,
    head: usize,

    activity: Vec<f64>,
    bump: f64,
    heap: Vec<u32>,
    places: Vec<u32>,

    seen: Vec<bool>,
    scratch: Vec<Lit>,
    broken: bool,
    learnts: usize,
    reductions: usize,

    pub conflicts: u64,
    /// Son `Sat` yanıtındaki değerler.
    pub model: Vec<bool>,
    /// Son `Unsat` yanıtında birlikte sağlanamayan varsayımlar. Boşsa varsayımlara gerek kalmadan çelişki vardır.
    pub core: Vec<Lit>,
}

const ABSENT: u32 = u32::MAX;
const DECAY: f64 = 0.95;
const RESTART: u64 = 100;

impl Solver {
    pub fn new() -> Solver {
        Solver { bump: 1.0, ..Solver::default() }
    }

    pub fn new_var(&mut self) -> Lit {
        let var = self.levels.len();
        self.values.extend([0, 0]);
        self.levels.push(0);
        self.positions.push(0);
        self.reasons.push(Reason::None);
        self.phases.push(false);
        self.watches.extend([Vec::new(), Vec::new()]);
        self.occurs.extend([Vec::new(), Vec::new()]);
        self.activity.push(0.0);
        self.places.push(ABSENT);
        self.seen.push(false);
        self.heap_insert(var);
        Lit::new(var, true)
    }

    pub fn len(&self) -> usize {
        self.levels.len()
    }

    pub fn is_empty(&self) -> bool {
        self.levels.is_empty()
    }

    /// Karar verirken ilk denenecek değer.
    pub fn prefer(&mut self, lit: Lit) {
        self.phases[lit.var()] = lit.is_positive();
    }

    pub fn is_true(&self, lit: Lit) -> bool {
        self.model[lit.var()] == lit.is_positive()
    }

    fn value(&self, lit: Lit) -> i8 {
        self.values[lit.index()]
    }

    pub fn add_clause(&mut self, lits: &[Lit]) {
        self.backtrack(0);
        let mut kept: Vec<Lit> = lits.iter().copied().filter(|&lit| self.value(lit) >= 0).collect();
        kept.sort_unstable();
        kept.dedup();
        if kept.iter().any(|&lit| self.value(lit) > 0) || kept.windows(2).any(|pair| pair[0] == !pair[1]) {
            return;
        }
        match kept[..] {
            [] => self.broken = true,
            [only] => self.enqueue(only, Reason::None),
            _ => {
                self.attach(&kept, false, 0);
            }
        }
    }

    pub fn add_at_most(&mut self, lits: &[Lit], bound: usize) -> usize {
        self.add_sum(lits.iter().map(|&lit| (lit, 1)).collect(), bound as u64)
    }

    pub fn add_at_least(&mut self, lits: &[Lit], bound: usize) {
        match bound {
            0 => {}
            1 => self.add_clause(lits),
            _ if bound > lits.len() => self.broken = true,
            _ => {
                self.add_sum(lits.iter().map(|&lit| (!lit, 1)).collect(), (lits.len() - bound) as u64);
            }
        }
    }

    /// `Σ ağırlık·terim ≤ bound`. Bir değişken en çok bir kez geçmelidir.
    pub fn add_sum(&mut self, mut terms: Vec<(Lit, u32)>, bound: u64) -> usize {
        self.backtrack(0);
        terms.retain(|&(_, weight)| weight > 0);
        terms.sort_by_key(|&(lit, weight)| (std::cmp::Reverse(weight), lit));
        let id = self.sums.len();
        let mut total = 0;
        for &(lit, weight) in &terms {
            self.occurs[lit.index()].push((id as u32, weight));
            if self.value(lit) > 0 && (self.positions[lit.var()] as usize) < self.head {
                total += u64::from(weight);
            }
        }
        self.sums.push(Sum { terms, bound, total });
        self.settle(id);
        id
    }

    /// Sınır yalnızca küçülebilir: öğrenilenler büyük sınıra göre de doğru kalmalı.
    pub fn tighten(&mut self, sum: usize, bound: u64) {
        assert!(bound <= self.sums[sum].bound);
        self.backtrack(0);
        self.sums[sum].bound = bound;
        self.settle(sum);
    }

    fn settle(&mut self, sum: usize) {
        if self.sums[sum].total > self.sums[sum].bound || !self.push_sum(sum) {
            self.broken = true;
        }
    }

    fn attach(&mut self, lits: &[Lit], learnt: bool, glue: u32) -> u32 {
        let id = self.clauses.len() as u32;
        self.clauses.push(Clause { start: self.arena.len() as u32, len: lits.len() as u32, glue, learnt, used: true });
        self.arena.extend_from_slice(lits);
        self.watches[lits[0].index()].push(Watch { clause: id, blocker: lits[1] });
        self.watches[lits[1].index()].push(Watch { clause: id, blocker: lits[0] });
        self.learnts += usize::from(learnt);
        id
    }

    fn enqueue(&mut self, lit: Lit, reason: Reason) {
        let var = lit.var();
        self.values[lit.index()] = 1;
        self.values[(!lit).index()] = -1;
        self.levels[var] = self.limits.len() as u32;
        self.positions[var] = self.trail.len() as u32;
        self.reasons[var] = reason;
        self.trail.push(lit);
    }

    fn backtrack(&mut self, level: usize) {
        if self.limits.len() <= level {
            return;
        }
        let target = self.limits[level];
        for at in (target..self.trail.len()).rev() {
            let lit = self.trail[at];
            if at < self.head {
                for &(sum, weight) in &self.occurs[lit.index()] {
                    self.sums[sum as usize].total -= u64::from(weight);
                }
            }
            self.values[lit.index()] = 0;
            self.values[(!lit).index()] = 0;
            self.phases[lit.var()] = lit.is_positive();
            if self.places[lit.var()] == ABSENT {
                self.heap_insert(lit.var());
            }
        }
        self.trail.truncate(target);
        self.limits.truncate(level);
        self.head = self.head.min(target);
    }

    fn propagate(&mut self) -> Option<Reason> {
        while self.head < self.trail.len() {
            let lit = self.trail[self.head];
            self.head += 1;
            if let Some(conflict) = self.push_sums(lit) {
                return Some(conflict);
            }
            if let Some(conflict) = self.push_clauses(!lit) {
                return Some(conflict);
            }
        }
        None
    }

    fn push_sums(&mut self, lit: Lit) -> Option<Reason> {
        let occurs = std::mem::take(&mut self.occurs[lit.index()]);
        // Geri alırken hepsi düşüldüğü için çakışma olsa da hepsi eklenir.
        for &(sum, weight) in &occurs {
            self.sums[sum as usize].total += u64::from(weight);
        }
        let conflict = occurs.iter().map(|&(sum, _)| sum).find(|&sum| {
            let Sum { total, bound, .. } = self.sums[sum as usize];
            total > bound || !self.push_sum(sum as usize)
        });
        self.occurs[lit.index()] = occurs;
        conflict.map(Reason::Sum)
    }

    /// Kalan paya sığmayan terimleri yanlış yapar. Yanlış yapılamayan varsa `false`.
    fn push_sum(&mut self, id: usize) -> bool {
        let slack = self.sums[id].bound - self.sums[id].total;
        if self.sums[id].terms.first().is_none_or(|&(_, weight)| u64::from(weight) <= slack) {
            return true;
        }
        let terms = std::mem::take(&mut self.sums[id].terms);
        for &(lit, weight) in &terms {
            if u64::from(weight) <= slack {
                break;
            }
            if self.value(lit) == 0 {
                self.enqueue(!lit, Reason::Sum(id as u32));
            }
        }
        self.sums[id].terms = terms;
        true
    }

    fn push_clauses(&mut self, falsified: Lit) -> Option<Reason> {
        let mut watches = std::mem::take(&mut self.watches[falsified.index()]);
        let mut conflict = None;
        let (mut read, mut write) = (0, 0);
        'watch: while read < watches.len() {
            let watch = watches[read];
            read += 1;
            if self.value(watch.blocker) > 0 {
                watches[write] = watch;
                write += 1;
                continue;
            }
            let clause = &self.clauses[watch.clause as usize];
            let (start, len) = (clause.start as usize, clause.len as usize);
            if self.arena[start] == falsified {
                self.arena.swap(start, start + 1);
            }
            let first = self.arena[start];
            let kept = Watch { clause: watch.clause, blocker: first };
            if self.value(first) > 0 {
                watches[write] = kept;
                write += 1;
                continue;
            }
            for at in start + 2..start + len {
                let other = self.arena[at];
                if self.value(other) >= 0 {
                    self.arena.swap(start + 1, at);
                    self.watches[other.index()].push(kept);
                    continue 'watch;
                }
            }
            watches[write] = kept;
            write += 1;
            if self.value(first) < 0 {
                conflict = Some(Reason::Clause(watch.clause));
                break;
            }
            self.enqueue(first, Reason::Clause(watch.clause));
        }
        watches.copy_within(read.., write);
        watches.truncate(write + watches.len() - read);
        self.watches[falsified.index()] = watches;
        conflict
    }

    /// `reason`ın `implied`ı neden zorladığı: hepsi doğru olan terimler `out`a eklenir. `None` çakışmanın kendisidir.
    fn explain(&mut self, reason: Reason, implied: Option<Lit>, out: &mut Vec<Lit>) {
        match reason {
            Reason::None => {}
            Reason::Clause(id) => {
                let clause = &mut self.clauses[id as usize];
                clause.used = true;
                let range = clause.start as usize..(clause.start + clause.len) as usize;
                out.extend(self.arena[range].iter().filter(|&&lit| Some(lit) != implied).map(|&lit| !lit));
            }
            Reason::Sum(id) => {
                let sum = &self.sums[id as usize];
                let before = implied.map_or(u32::MAX, |lit| self.positions[lit.var()]);
                let own =
                    implied.map_or(0, |lit| u64::from(sum.terms.iter().find(|&&(term, _)| term == !lit).expect("terim toplamda olmalı").1));
                let mut total = own;
                for &(lit, weight) in &sum.terms {
                    if total > sum.bound {
                        break;
                    }
                    if self.values[lit.index()] > 0 && self.positions[lit.var()] < before {
                        out.push(lit);
                        total += u64::from(weight);
                    }
                }
                debug_assert!(total > sum.bound);
            }
        }
    }

    /// Çakışmadan yeni bir yan tümce çıkarır (ilk tek dayanak noktası). İlk terim zorlanacak olandır.
    fn analyze(&mut self, conflict: Reason) -> (Vec<Lit>, usize, u32) {
        let level = self.limits.len() as u32;
        let mut learnt = Vec::new();
        let mut causes = std::mem::take(&mut self.scratch);
        causes.clear();
        self.explain(conflict, None, &mut causes);
        let mut open = 0;
        let mut at = self.trail.len();
        let pivot = loop {
            for &lit in &causes {
                let var = lit.var();
                if self.seen[var] || self.levels[var] == 0 {
                    continue;
                }
                self.seen[var] = true;
                self.bump_var(var);
                if self.levels[var] == level {
                    open += 1;
                } else {
                    learnt.push(!lit);
                }
            }
            loop {
                at -= 1;
                if self.seen[self.trail[at].var()] {
                    break;
                }
            }
            let lit = self.trail[at];
            open -= 1;
            if open == 0 {
                break lit;
            }
            self.seen[lit.var()] = false;
            causes.clear();
            self.explain(self.reasons[lit.var()], Some(lit), &mut causes);
        };
        self.seen[pivot.var()] = false;

        // Geri kalanların zaten zorladığı terimler atılır.
        let marked = learnt.clone();
        learnt.retain(|&lit| {
            let reason = self.reasons[lit.var()];
            if reason == Reason::None {
                return true;
            }
            causes.clear();
            self.explain(reason, Some(!lit), &mut causes);
            causes.iter().any(|cause| !self.seen[cause.var()] && self.levels[cause.var()] > 0)
        });
        for lit in marked {
            self.seen[lit.var()] = false;
        }
        self.scratch = causes;

        let back = learnt.iter().map(|lit| self.levels[lit.var()]).max().unwrap_or(0);
        if let Some(second) = learnt.iter().position(|lit| self.levels[lit.var()] == back) {
            learnt.swap(0, second);
        }
        let mut levels: Vec<u32> = learnt.iter().map(|lit| self.levels[lit.var()]).collect();
        levels.sort_unstable();
        levels.dedup();
        learnt.insert(0, !pivot);
        (learnt, back as usize, levels.len() as u32 + 1)
    }

    /// Yanlış çıkan `failed` varsayımının dayandığı varsayımlar.
    fn analyze_core(&mut self, failed: Lit) {
        self.core.clear();
        self.core.push(failed);
        if self.levels[failed.var()] == 0 {
            return;
        }
        let mut causes = std::mem::take(&mut self.scratch);
        self.seen[failed.var()] = true;
        for at in (self.limits[0]..self.trail.len()).rev() {
            let lit = self.trail[at];
            if !std::mem::take(&mut self.seen[lit.var()]) {
                continue;
            }
            if self.reasons[lit.var()] == Reason::None {
                // Karar düzeylerindeki her şey burada varsayımdır.
                self.core.push(lit);
                continue;
            }
            causes.clear();
            self.explain(self.reasons[lit.var()], Some(lit), &mut causes);
            for cause in &causes {
                self.seen[cause.var()] = self.levels[cause.var()] > 0;
            }
        }
        self.scratch = causes;
        self.core.sort_unstable();
        self.core.dedup();
    }

    pub fn solve(&mut self, assumptions: &[Lit], budget: u64) -> Outcome {
        self.backtrack(0);
        self.core.clear();
        if self.broken || self.propagate().is_some() {
            self.broken = true;
            return Outcome::Unsat;
        }
        let end = self.conflicts + budget;
        let mut round = 0;
        loop {
            round += 1;
            let stop = end.min(self.conflicts + RESTART * luby(round));
            match self.search(assumptions, stop) {
                Outcome::Unknown if self.conflicts >= end => {
                    self.backtrack(0);
                    return Outcome::Unknown;
                }
                Outcome::Unknown => {}
                outcome => {
                    self.backtrack(0);
                    return outcome;
                }
            }
            self.backtrack(0);
            if self.learnts > 4000 + 600 * self.reductions {
                self.reduce();
            }
        }
    }

    fn search(&mut self, assumptions: &[Lit], stop: u64) -> Outcome {
        loop {
            if let Some(conflict) = self.propagate() {
                self.conflicts += 1;
                if self.limits.is_empty() {
                    self.broken = true;
                    return Outcome::Unsat;
                }
                let (learnt, back, glue) = self.analyze(conflict);
                self.backtrack(back);
                let reason = if learnt.len() > 1 { Reason::Clause(self.attach(&learnt, true, glue)) } else { Reason::None };
                self.enqueue(learnt[0], reason);
                self.bump /= DECAY;
                continue;
            }
            if self.conflicts >= stop {
                return Outcome::Unknown;
            }
            if let Some(&next) = assumptions.get(self.limits.len()) {
                if self.value(next) < 0 {
                    self.analyze_core(next);
                    return Outcome::Unsat;
                }
                self.limits.push(self.trail.len());
                if self.value(next) == 0 {
                    self.enqueue(next, Reason::None);
                }
                continue;
            }
            let Some(var) = self.next_var() else {
                self.model.clear();
                self.model.extend(self.values.iter().step_by(2).map(|&value| value > 0));
                return Outcome::Sat;
            };
            self.limits.push(self.trail.len());
            self.enqueue(Lit::new(var, self.phases[var]), Reason::None);
        }
    }

    fn next_var(&mut self) -> Option<usize> {
        while let Some(var) = self.heap_pop() {
            if self.values[var << 1] == 0 {
                return Some(var);
            }
        }
        None
    }

    /// Öğrenilenlerin işe yaramayan yarısını atar. Karar düzeyi 0'dayken çağrılır.
    fn reduce(&mut self) {
        self.reductions += 1;
        let mut weak: Vec<usize> = Vec::new();
        for (id, clause) in self.clauses.iter_mut().enumerate() {
            let used = std::mem::take(&mut clause.used);
            if clause.learnt && clause.glue > 2 && !used {
                weak.push(id);
            }
        }
        weak.sort_by_key(|&id| std::cmp::Reverse((self.clauses[id].glue, self.clauses[id].len)));
        weak.truncate(weak.len().min(self.learnts / 2));
        let mut dropped = vec![false; self.clauses.len()];
        for id in weak {
            dropped[id] = true;
        }

        let clauses = std::mem::take(&mut self.clauses);
        let arena = std::mem::take(&mut self.arena);
        self.watches.iter_mut().for_each(Vec::clear);
        self.learnts = 0;
        for (clause, dropped) in clauses.into_iter().zip(dropped) {
            let mut lits = arena[clause.start as usize..(clause.start + clause.len) as usize].to_vec();
            if dropped || lits.iter().any(|&lit| self.value(lit) > 0) {
                continue;
            }
            // Düzey 0'da yanlış olanlar bir daha doğru olmaz.
            lits.retain(|&lit| self.value(lit) == 0);
            let id = self.attach(&lits, clause.learnt, clause.glue);
            self.clauses[id as usize].used = false;
        }
        // Yan tümce numaraları değişti, düzey 0'ın nedenleri zaten sorulmaz.
        for &lit in &self.trail {
            self.reasons[lit.var()] = Reason::None;
        }
    }

    fn bump_var(&mut self, var: usize) {
        self.activity[var] += self.bump;
        if self.activity[var] > 1e100 {
            self.activity.iter_mut().for_each(|activity| *activity *= 1e-100);
            self.bump *= 1e-100;
        }
        if self.places[var] != ABSENT {
            self.heap_up(self.places[var] as usize);
        }
    }

    fn heap_insert(&mut self, var: usize) {
        self.places[var] = self.heap.len() as u32;
        self.heap.push(var as u32);
        self.heap_up(self.heap.len() - 1);
    }

    fn heap_pop(&mut self) -> Option<usize> {
        let top = *self.heap.first()? as usize;
        self.places[top] = ABSENT;
        let last = self.heap.pop()?;
        if !self.heap.is_empty() {
            self.heap[0] = last;
            self.places[last as usize] = 0;
            self.heap_down(0);
        }
        Some(top)
    }

    fn heap_up(&mut self, mut at: usize) {
        let var = self.heap[at];
        while at > 0 {
            let parent = (at - 1) / 2;
            if self.activity[self.heap[parent] as usize] >= self.activity[var as usize] {
                break;
            }
            self.heap[at] = self.heap[parent];
            self.places[self.heap[at] as usize] = at as u32;
            at = parent;
        }
        self.heap[at] = var;
        self.places[var as usize] = at as u32;
    }

    fn heap_down(&mut self, mut at: usize) {
        let var = self.heap[at];
        loop {
            let mut child = 2 * at + 1;
            if child >= self.heap.len() {
                break;
            }
            if child + 1 < self.heap.len() && self.activity[self.heap[child + 1] as usize] > self.activity[self.heap[child] as usize] {
                child += 1;
            }
            if self.activity[self.heap[child] as usize] <= self.activity[var as usize] {
                break;
            }
            self.heap[at] = self.heap[child];
            self.places[self.heap[at] as usize] = at as u32;
            at = child;
        }
        self.heap[at] = var;
        self.places[var as usize] = at as u32;
    }
}

/// 1 1 2 1 1 2 4 1 1 2 1 1 2 4 8 …
fn luby(mut round: u64) -> u64 {
    loop {
        let size = 64 - round.leading_zeros();
        if round == (1 << size) - 1 {
            return 1 << (size - 1);
        }
        round -= (1 << (size - 1)) - 1;
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn luby_sequence() {
        assert_eq!((1..=15).map(luby).collect::<Vec<_>>(), [1, 1, 2, 1, 1, 2, 4, 1, 1, 2, 1, 1, 2, 4, 8]);
    }
}
