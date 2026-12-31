//! Sayarak görülen imkânsızlıklar: 20 boş saate 22 ders, 12 sınıfın dersi varken gelebilen 11 öğretmen.
//!
//! Çözücü bunları da bulur ama dakikalarca sürebilir ve sonucu yüzlerce kurallık bir listedir. Sayım anında biter
//! ve tek cümleyle söylenir.

use crate::check::Rule;
use crate::school::{Course, School, Slot, many, say};

pub struct Shortage {
    pub text: String,
    /// Bu kurallar başka hiçbir şeye gerek kalmadan birlikte sağlanamaz.
    pub rules: Vec<Rule>,
}

pub fn shortage(school: &School) -> Option<Shortage> {
    class_hours(school)
        .or_else(|| teacher_hours(school))
        .or_else(|| room_hours(school))
        .or_else(|| course_days(school))
        .or_else(|| crowding(school))
}

fn placed(courses: &[usize]) -> Vec<Rule> {
    courses.iter().map(|&course| Rule::Placed(course)).collect()
}

fn count(open: &[bool]) -> usize {
    open.iter().filter(|&&open| open).count()
}

fn class_hours(school: &School) -> Option<Shortage> {
    school.classes.iter().enumerate().find_map(|(id, class)| {
        let (open, load) = (count(&class.open), school.load(&class.courses));
        (load > open).then(|| Shortage {
            text: say!(
                school.english,
                "{}: open {} a week, but its lessons take {load}.",
                "{}: haftada {} saati açık, dersleri {load} saat tutuyor.",
                class.name,
                if school.english { many(open, "hour") } else { open.to_string() }
            ),
            rules: [placed(&class.courses), vec![Rule::Class(id), Rule::ClassClosed(id)]].concat(),
        })
    })
}

/// Öğretmenin bu günlerde en çok kaç saat derse girebileceği.
fn supply(school: &School, teacher: usize, days: &[usize]) -> usize {
    let teacher = &school.teachers[teacher];
    let mut hours: Vec<usize> =
        days.iter().map(|&day| count(&teacher.open[school.day(day)]).min(teacher.daily.unwrap_or(usize::MAX))).collect();
    hours.sort_unstable_by(|a, b| b.cmp(a));
    hours.iter().take(school.days.saturating_sub(teacher.free_days)).sum()
}

fn teacher_rules(school: &School, id: usize) -> Vec<Rule> {
    let teacher = &school.teachers[id];
    let mut rules = vec![Rule::Teacher(id), Rule::TeacherClosed(id)];
    rules.extend((teacher.free_days > 0).then_some(Rule::TeacherFree(id)));
    rules.extend(teacher.daily.map(|_| Rule::TeacherDaily(id)));
    rules
}

fn teacher_hours(school: &School) -> Option<Shortage> {
    let days: Vec<usize> = (0..school.days).collect();
    school.teachers.iter().enumerate().find_map(|(id, teacher)| {
        let (room, load) = (supply(school, id, &days), school.load(&teacher.courses));
        let en = school.english;
        let mut limits = String::new();
        if teacher.free_days > 0 {
            let free = teacher.free_days;
            limits += &say!(en, " with {}", "{} boş günle ", if en { many(free, "free day") } else { free.to_string() });
        }
        if let Some(daily) = teacher.daily {
            limits +=
                &say!(en, ", at most {} a day", "günde en çok {} dersle ", if en { many(daily, "period") } else { daily.to_string() });
        }
        (load > room).then(|| Shortage {
            text: say!(
                en,
                "{name}: can teach {} a week{limits}, but the lessons take {load}.",
                "{name}: {limits}haftada {} saat girebiliyor, dersleri {load} saat tutuyor.",
                if en { many(room, "hour") } else { room.to_string() },
                name = teacher.name
            ),
            rules: [placed(&teacher.courses), teacher_rules(school, id)].concat(),
        })
    })
}

fn room_hours(school: &School) -> Option<Shortage> {
    school.rooms.iter().enumerate().find_map(|(id, room)| {
        let (space, load) = (room.count * school.slots(), school.load(&room.courses));
        (load > space).then(|| Shortage {
            text: say!(
                school.english,
                "{}: can be used {} a week, but the lessons there take {load}.",
                "{}: haftada {} saat kullanılabiliyor, oradaki dersler {load} saat tutuyor.",
                room.name,
                if school.english { many(space, "hour") } else { space.to_string() }
            ),
            rules: [placed(&room.courses), vec![Rule::Room(id)]].concat(),
        })
    })
}

/// Dersin blokları, konabildiği günlere sığmıyor.
fn course_days(school: &School) -> Option<Shortage> {
    let week = Window::Days((0..school.days).collect());
    school.courses.iter().enumerate().find(|(_, course)| week.capacity(school, course) < course.total()).map(|(id, course)| {
        let days: Vec<usize> = (0..school.days).filter(|&day| Window::Days(vec![day]).capacity(school, course) > 0).collect();
        let blocks: Vec<String> = course.blocks.iter().map(usize::to_string).collect();
        let en = school.english;
        let place = match days.len() {
            0 => say!(en, "there is no day they can go on", "konabileceği hiçbir gün yok"),
            _ => say!(en, "the days they can go on are not enough: {}", "konabildiği günler yetmiyor: {}", Window::Days(days).name(school)),
        };
        let mut rules = vec![Rule::Placed(id), Rule::Spread(id)];
        rules.extend(course.classes.iter().flat_map(|&class| [Rule::Class(class), Rule::ClassClosed(class)]));
        rules.extend(course.teachers.iter().map(|&teacher| Rule::TeacherClosed(teacher)));
        Shortage {
            text: say!(
                en,
                "{}: its blocks ({}) must be on different days, but {place}.",
                "{}: {} saatlik blokları ayrı günlerde olmalı, {place}.",
                school.course_name(id),
                blocks.join("+")
            ),
            rules,
        }
    })
}

/// Haftanın bakılan parçası.
#[derive(Clone)]
enum Window {
    Slot(Slot),
    Days(Vec<usize>),
}

impl Window {
    fn all(school: &School) -> Vec<Window> {
        let days = (1..1usize << school.days).map(|set| Window::Days((0..school.days).filter(|day| set >> day & 1 == 1).collect()));
        (0..school.slots()).map(Window::Slot).chain(days).collect()
    }

    fn days(&self) -> usize {
        match self {
            Window::Slot(_) => 0,
            Window::Days(days) => days.len(),
        }
    }

    fn name(&self, school: &School) -> String {
        match self {
            Window::Slot(slot) => school.slot_name(*slot),
            Window::Days(days) => days.iter().map(|&day| school.day_name(day)).collect::<Vec<_>>().join(", "),
        }
    }

    /// Sınıfın burada en az kaç saat ders görmesi gerektiği: gerisi haftanın kalanına sığmaz.
    fn demand(&self, school: &School, class: usize) -> usize {
        let open = &school.classes[class].open;
        let inside = match self {
            Window::Slot(slot) => usize::from(open[*slot]),
            Window::Days(days) => days.iter().map(|&day| count(&open[school.day(day)])).sum(),
        };
        (school.load(&school.classes[class].courses) + inside).saturating_sub(count(open))
    }

    /// Dersin burada en çok kaç saat yapılabileceği. Günde bir blok kuralı da hesaba katılır.
    fn capacity(&self, school: &School, course: &Course) -> usize {
        let open = |slot: Slot| {
            course.classes.iter().all(|&class| school.classes[class].open[slot])
                && course.teachers.iter().all(|&teacher| school.teachers[teacher].open[slot])
        };
        let starts = |slot: Slot, len: usize| school.fits(slot, len) && (slot..slot + len).all(open);
        match self {
            Window::Slot(slot) => usize::from(course.blocks.iter().any(|&len| {
                let first = school.day(school.day_of(*slot)).start.max((slot + 1).saturating_sub(len));
                (first..=*slot).any(|start| starts(start, len))
            })),
            Window::Days(days) => {
                let (mut placed, mut hours) = (0, 0);
                for &len in &course.blocks {
                    if days.iter().filter(|&&day| school.day(day).any(|slot| starts(slot, len))).count() > placed {
                        placed += 1;
                        hours += len;
                    }
                }
                hours
            }
        }
    }

    fn supply(&self, school: &School, teacher: usize) -> usize {
        match self {
            Window::Slot(slot) => usize::from(school.teachers[teacher].open[*slot]),
            Window::Days(days) => supply(school, teacher, days),
        }
    }
}

/// Sınıflardan derslere, derslerden öğretmenlere akan saatler.
struct Flow<'a> {
    school: &'a School,
    demand: Vec<usize>,
    /// Birleşik ve öğretmensiz derslerden gelen saat. Bunlarda öğretmene bakılmaz: sonuç iyimser kalır, yanlış olmaz.
    free: Vec<usize>,
    capacity: Vec<usize>,
    supply: Vec<usize>,
}

struct Taken {
    given: Vec<usize>,
    used: Vec<usize>,
}

impl Flow<'_> {
    fn new<'a>(school: &'a School, window: &Window) -> Flow<'a> {
        let demand: Vec<usize> = (0..school.classes.len()).map(|class| window.demand(school, class)).collect();
        let mut free = vec![0; demand.len()];
        let mut capacity = vec![0; school.courses.len()];
        for (id, course) in school.courses.iter().enumerate() {
            let hours = window.capacity(school, course);
            if course.classes.len() == 1 && !course.teachers.is_empty() {
                capacity[id] = hours;
            } else {
                course.classes.iter().for_each(|&class| free[class] += hours);
            }
        }
        let supply = (0..school.teachers.len()).map(|teacher| window.supply(school, teacher)).collect();
        Flow { school, demand, free, capacity, supply }
    }

    fn wanted(&self, classes: &[usize]) -> usize {
        classes.iter().map(|&class| self.demand[class]).sum()
    }

    /// `classes`ın birlikte alabildiği en çok saat.
    fn most(&self, classes: &[usize]) -> usize {
        let mut taken = Taken { given: vec![0; self.capacity.len()], used: vec![0; self.supply.len()] };
        let mut total = 0;
        for &class in classes {
            let free = self.free[class].min(self.demand[class]);
            let pushed =
                (free..self.demand[class]).take_while(|_| self.push(class, &mut taken, &mut vec![false; self.demand.len()])).count();
            total += free + pushed;
        }
        total
    }

    fn short(&self, classes: &[usize]) -> bool {
        self.most(classes) < self.wanted(classes)
    }

    /// Sınıfa bir saat daha bulur.
    fn push(&self, class: usize, taken: &mut Taken, visited: &mut [bool]) -> bool {
        visited[class] = true;
        for &course in &self.school.classes[class].courses {
            if taken.given[course] >= self.capacity[course] {
                continue;
            }
            let teacher = self.school.courses[course].teachers[0];
            if taken.used[teacher] < self.supply[teacher] {
                taken.used[teacher] += 1;
                taken.given[course] += 1;
                return true;
            }
            // Öğretmenin başka sınıfa verdiği saat, o sınıf başkasından alabiliyorsa buraya kayar.
            for &other in &self.school.teachers[teacher].courses {
                if taken.given[other] == 0 || self.school.courses[other].teachers[0] != teacher {
                    continue;
                }
                let owner = self.school.courses[other].classes[0];
                if !visited[owner] && self.push(owner, taken, visited) {
                    taken.given[other] -= 1;
                    taken.given[course] += 1;
                    return true;
                }
            }
        }
        false
    }
}

/// Haftanın bir parçasında derste olması gereken sınıflara yetecek öğretmen yok.
fn crowding(school: &School) -> Option<Shortage> {
    let mut found: Option<(Window, Vec<usize>)> = None;
    for window in Window::all(school) {
        let flow = Flow::new(school, &window);
        let mut classes: Vec<usize> = (0..school.classes.len()).filter(|&class| flow.demand[class] > 0).collect();
        if !flow.short(&classes) {
            continue;
        }
        // Çıkarılınca da yetmiyorsa o sınıf sıkışıklığın parçası değildir.
        let mut at = 0;
        while at < classes.len() {
            let mut fewer = classes.clone();
            fewer.remove(at);
            if flow.short(&fewer) { classes = fewer } else { at += 1 }
        }
        let better = found.as_ref().is_none_or(|(known, own)| (classes.len(), window.days()) < (own.len(), known.days()));
        if better {
            found = Some((window, classes));
        }
    }
    let (window, classes) = found?;
    let flow = Flow::new(school, &window);
    let names: Vec<&str> = classes.iter().map(|&class| school.classes[class].name.as_str()).collect();
    let names = names.join(", ");
    let (when, wanted, most) = (window.name(school), flow.wanted(&classes), flow.most(&classes));
    let en = school.english;
    let text = match (&window, classes.len()) {
        (Window::Slot(_), 1) => say!(
            en,
            "{when}: {names} must be in class, but there is no lesson that can be given then.",
            "{when}: {names} derste olmalı, ama o saatte verilebilecek dersi yok."
        ),
        (Window::Slot(_), count) => say!(
            en,
            "{when}: {names} must all be in class ({count} classes), but the available teachers can cover at most {most}.",
            "{when}: {names} aynı anda derste olmalı ({count} sınıf), ama gelebilen öğretmenlerle en çok {most} sınıfa ders verilebiliyor."
        ),
        (Window::Days(days), count) if en => format!(
            "{when}: {names} {} at least {} of lessons{}, but at most {most} can be taught {}.",
            if count == 1 { "needs" } else { "need" },
            many(wanted, "hour"),
            if count == 1 { "" } else { " in total" },
            if days.len() == 1 { "that day" } else { "on those days" }
        ),
        (Window::Days(days), count) => format!(
            "{when}: {names} {}en az {wanted} saat ders görmeli, ama {} en çok {most} saat ders verilebiliyor.",
            if count == 1 { "" } else { "toplam " },
            if days.len() == 1 { "o gün" } else { "o günlerde" }
        ),
    };

    let mut rules = Vec::new();
    for class in classes {
        rules.extend([Rule::Class(class), Rule::ClassClosed(class)]);
        for &id in &school.classes[class].courses {
            let course = &school.courses[id];
            rules.push(Rule::Placed(id));
            rules.extend((course.blocks.len() > 1).then_some(Rule::Spread(id)));
            rules.extend(course.teachers.iter().flat_map(|&teacher| teacher_rules(school, teacher)));
            rules.extend(course.classes.iter().map(|&other| Rule::ClassClosed(other)));
        }
    }
    rules.sort_unstable();
    rules.dedup();
    Some(Shortage { text, rules })
}
