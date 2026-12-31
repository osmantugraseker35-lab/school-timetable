//! Birkaç derslik okullarda bütün yerleşimler denenir: program var mı, en iyisi ne kadar, yoksa neden yok.

use cizelge::check::{Rule, faults, violations};
use cizelge::explain::Explanation;
use cizelge::generate;
use cizelge::rng::Rng;
use cizelge::school::{ClassFile, CourseFile, Placement, RoomFile, School, SchoolFile, TeacherFile, When, Wish};
use cizelge::search::{Search, State};

fn small(rng: &mut Rng) -> SchoolFile {
    let (days, hours) = (2 + rng.below(2), 3 + rng.below(2));
    let slots = days * hours;
    let some = |rng: &mut Rng, percent: usize| (0..slots).filter(|_| rng.chance(percent)).collect::<Vec<_>>();
    let classes = 1 + rng.below(2);
    let teachers = 2 + rng.below(2);
    let mut file = SchoolFile {
        days: (0..days).map(|day| format!("{}. gün", day + 1)).collect(),
        hours,
        lunch: rng.chance(40).then_some(2),
        rooms: vec![RoomFile { name: "salon".into(), count: 1 }],
        ..SchoolFile::default()
    };
    for id in 0..classes {
        let percent = [0, 0, 20][rng.below(3)];
        file.classes.push(ClassFile { name: format!("S{id}"), closed: some(rng, percent), ..ClassFile::default() });
    }
    for id in 0..teachers {
        let percent = [0, 20, 40][rng.below(3)];
        file.teachers.push(TeacherFile {
            name: format!("Ö{id}"),
            closed: some(rng, percent),
            avoided: some(rng, 15),
            free_days: usize::from(rng.chance(20)),
            daily: rng.chance(20).then(|| 1 + rng.below(2)),
            ..TeacherFile::default()
        });
    }
    let mut blocks = 0;
    while blocks < 5 {
        let own: Vec<usize> = (0..1 + rng.below(3)).map(|_| 1 + usize::from(rng.chance(35))).collect();
        blocks += own.len();
        let both = classes > 1 && rng.chance(10);
        let class = rng.below(classes);
        let assistants = rng.below(10);
        let teacher = rng.below(teachers);
        file.courses.push(CourseFile {
            name: format!("D{}", file.courses.len()),
            classes: (0..classes).filter(|&id| both || id == class).map(|id| format!("S{id}")).collect(),
            teachers: (0..teachers)
                .filter(|&id| (id == teacher && assistants != 1) || assistants == 0)
                .map(|id| format!("Ö{id}"))
                .collect(),
            room: rng.chance(25).then(|| "salon".into()),
            blocks: own,
        });
    }
    for course in &file.courses {
        let wish = match rng.below(8) {
            0 => Wish::When(When::Morning),
            1 => Wish::When(When::Afternoon),
            2 => Wish::When(When::Edges),
            3 => Wish::Except(some(rng, 30)),
            _ => continue,
        };
        file.wishes.insert(course.name.clone(), wish);
    }
    file
}

/// `active` kurallarına uyan programların en ucuzu.
struct Brute<'a> {
    school: &'a School,
    locked: &'a [Placement],
    before: &'a [Placement],
    active: &'a dyn Fn(Rule) -> bool,
    blocks: Vec<(usize, usize)>,
    table: Vec<Placement>,
    best: Option<u64>,
    /// En ucuzu değil, herhangi biri yeter.
    any: bool,
}

impl Brute<'_> {
    fn run(school: &School, locked: &[Placement], before: &[Placement], active: &dyn Fn(Rule) -> bool, any: bool) -> Option<u64> {
        // Yerleşmesi şart olmayan ders ancak bir boşluğu ya da kilidi doldurarak işe yarar.
        let useful = |course: usize| {
            active(Rule::Placed(course))
                || school.courses[course].classes.iter().any(|&class| active(Rule::ClassGap(class)))
                || locked.iter().enumerate().any(|(id, lock)| lock.course == course && active(Rule::Locked(id)))
        };
        let blocks = (0..school.courses.len())
            .filter(|&course| useful(course))
            .flat_map(|course| school.courses[course].blocks.iter().map(move |&len| (course, len)))
            .collect();
        let mut brute = Brute { school, locked, before, active, blocks, table: Vec::new(), best: None, any };
        brute.place(0);
        brute.best
    }

    fn place(&mut self, at: usize) {
        if self.any && self.best.is_some() {
            return;
        }
        let final_only = |rule: Rule| matches!(rule, Rule::Placed(_) | Rule::ClassGap(_) | Rule::TeacherFree(_));
        let whole = at == self.blocks.len();
        // Blok ekledikçe düzelebilen kurallara yalnızca sonda bakılır.
        if violations(self.school, &self.table).iter().any(|found| (self.active)(found.rule) && (whole || !final_only(found.rule))) {
            return;
        }
        if whole {
            let kept = self.locked.iter().enumerate().all(|(id, lock)| !(self.active)(Rule::Locked(id)) || self.table.contains(lock));
            if kept {
                let cost = faults(self.school, &self.table, self.before).cost();
                self.best = Some(self.best.map_or(cost, |best| best.min(cost)));
            }
            return;
        }
        let (course, len) = self.blocks[at];
        if !(self.active)(Rule::Placed(course)) {
            self.place(at + 1);
        }
        // Eş bloklar yalnızca artan sırada denenir.
        let from = self.table.last().filter(|last| (last.course, last.len) == (course, len)).map_or(0, |last| last.slot + 1);
        for slot in (from..self.school.slots()).filter(|&slot| self.school.fits(slot, len)) {
            self.table.push(Placement { course, slot, len, locked: false });
            self.place(at + 1);
            self.table.pop();
        }
    }
}

fn finish(school: &School, locked: &[Placement], before: &[Placement]) -> Search {
    let mut search = Search::new(school.clone(), locked, before, 7);
    while !matches!(search.step(10_000), State::Best | State::Impossible) {}
    search
}

fn random_locks(rng: &mut Rng, school: &School) -> Vec<Placement> {
    let course = rng.below(school.courses.len());
    let len = school.courses[course].blocks[0];
    let starts: Vec<usize> = (0..school.slots()).filter(|&slot| school.fits(slot, len)).collect();
    if starts.is_empty() || !rng.chance(30) {
        return Vec::new();
    }
    vec![Placement { course, slot: *rng.pick(&starts), len, locked: false }]
}

fn seeds(count: u64) -> std::ops::Range<u64> {
    let first = std::env::var("TOHUM_BASI").map_or(0, |text| text.parse().expect("TOHUM_BASI sayı olmalı"));
    first..first + count
}

#[test]
fn finds_the_best_table_or_proves_there_is_none() {
    let (mut possible, mut impossible) = (0, 0);
    for seed in seeds(400) {
        let mut rng = Rng::new(seed);
        let school = School::new(&small(&mut rng)).unwrap();
        let locked = random_locks(&mut rng, &school);
        let mut before = Vec::new();
        for turn in 0..2 {
            let expected = Brute::run(&school, &locked, &before, &|_| true, false);
            let search = finish(&school, &locked, &before);
            match expected {
                None => {
                    impossible += 1;
                    assert_eq!(search.state, State::Impossible, "tohum {seed}");
                }
                Some(cost) => {
                    possible += 1;
                    assert_eq!(violations(&school, &search.table), [], "tohum {seed}");
                    assert!(locked.iter().all(|lock| search.table.contains(lock)), "tohum {seed}");
                    assert_eq!((search.state, search.faults.cost()), (State::Best, cost), "tohum {seed} tur {turn}");
                }
            }
            // İkinci turda bir önceki programa yakın kalması da istenir.
            before = search.table.clone();
            if let Some(block) = before.first_mut() {
                block.slot = (0..school.slots()).rfind(|&slot| school.fits(slot, block.len)).unwrap();
            }
        }
    }
    assert!(possible > 100 && impossible > 100, "{possible} {impossible}");
}

#[test]
fn explanations_are_true_and_minimal() {
    let (mut counted, mut searched) = (0, 0);
    for seed in seeds(400) {
        let mut rng = Rng::new(seed);
        let school = School::new(&small(&mut rng)).unwrap();
        let locked = random_locks(&mut rng, &school);
        let possible = |active: &dyn Fn(Rule) -> bool| Brute::run(&school, &locked, &[], active, true).is_some();
        let Some(mut found) = Explanation::find(&school, &locked, 1_000_000) else {
            assert!(possible(&|_| true), "tohum {seed}: program yok ama neden bulunamadı");
            continue;
        };
        while found.next_relief(1_000_000) {}
        let (rules, headline) = (&found.rules, &found.headline);
        assert!(!possible(&|rule| rules.contains(&rule)), "tohum {seed}: bu kurallar sağlanabiliyor {headline:?} {rules:?}");
        if found.headline.is_some() {
            counted += 1;
        } else {
            searched += 1;
            assert!(found.exact, "tohum {seed}");
            for &extra in rules {
                assert!(possible(&|rule| rule != extra && rules.contains(&rule)), "tohum {seed}: {extra:?} gereksiz {rules:?}");
            }
        }
        for &rule in rules {
            let helps = possible(&|other| other != rule) && !matches!(rule, Rule::Teacher(_) | Rule::Class(_));
            assert_eq!(found.relief.contains(&rule), helps, "tohum {seed}: {rule:?}");
        }
    }
    assert!(counted > 20 && searched > 50, "{counted} {searched}");
}

#[test]
fn a_real_sized_school_gets_a_valid_table() {
    let school = School::new(&generate::school(12, 3)).unwrap();
    let mut search = Search::new(school.clone(), &[], &[], 1);
    while search.state == State::Looking {
        search.step(5000);
    }
    let first = search.faults.cost();
    for _ in 0..60 {
        search.step(1000);
        assert_eq!(violations(&school, &search.table), []);
    }
    assert!(search.faults.cost() < first / 2, "{first} {:?}", search.faults);
}
