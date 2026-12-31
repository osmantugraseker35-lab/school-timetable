//! Denemeler için uydurma okullar. Ders saatleri Anadolu lisesi çizelgesinden (09.05.2025, 5 sayılı karar), adlar uydurmadır.

use crate::rng::Rng;
use crate::school::{ClassFile, CourseFile, RoomFile, SchoolFile, TeacherFile};

const DAYS: [&str; 5] = ["Pazartesi", "Salı", "Çarşamba", "Perşembe", "Cuma"];

/// Ders ve 9, 10, 11, 12. sınıftaki haftalık saati.
const COMMON: &[(&str, [usize; 4])] = &[
    ("Türk Dili ve Edebiyatı", [5, 5, 5, 5]),
    ("Din Kültürü ve Ahlak Bilgisi", [2, 2, 2, 2]),
    ("Tarih", [2, 2, 2, 0]),
    ("T.C. İnkılap Tarihi ve Atatürkçülük", [0, 0, 0, 2]),
    ("Coğrafya", [2, 2, 0, 0]),
    ("Matematik", [6, 6, 0, 0]),
    ("Fizik", [2, 2, 0, 0]),
    ("Kimya", [2, 2, 0, 0]),
    ("Biyoloji", [2, 2, 0, 0]),
    ("Felsefe", [0, 2, 2, 0]),
    ("İngilizce", [4, 4, 4, 4]),
    ("Beden Eğitimi ve Spor", [2, 2, 2, 2]),
    ("Görsel Sanatlar", [2, 2, 2, 0]),
    ("Sağlık Bilgisi ve Trafik Kültürü", [1, 0, 0, 0]),
    ("Rehberlik ve Yönlendirme", [1, 1, 1, 1]),
];

type Electives = &'static [(&'static str, usize)];

const FREE: [Electives; 2] = [
    &[("Seçmeli İkinci Yabancı Dil", 2), ("Seçmeli Bilişim Teknolojileri", 1), ("Seçmeli Sanat Eğitimi", 2), ("Seçmeli Spor Eğitimi", 2)],
    &[("Seçmeli İkinci Yabancı Dil", 2), ("Seçmeli Bilişim Teknolojileri", 2), ("Seçmeli Spor Eğitimi", 2)],
];

/// 11 ve 12. sınıfta sayısal ve eşit ağırlık şubelerinin seçmelileri.
const SCIENCE: [Electives; 2] = [
    &[("Seçmeli Matematik", 6), ("Seçmeli Fizik", 4), ("Seçmeli Kimya", 4), ("Seçmeli Biyoloji", 4), ("Seçmeli İkinci Yabancı Dil", 2)],
    &[
        ("Seçmeli Matematik", 6),
        ("Seçmeli Fizik", 4),
        ("Seçmeli Kimya", 4),
        ("Seçmeli Biyoloji", 4),
        ("Matematik Uygulamaları", 2),
        ("Fen Bilimleri Uygulamaları", 2),
        ("Seçmeli Spor Eğitimi", 2),
    ],
];
const MIXED: [Electives; 2] = [
    &[
        ("Seçmeli Matematik", 6),
        ("Seçmeli Türk Dili ve Edebiyatı", 5),
        ("Seçmeli Tarih", 4),
        ("Seçmeli Coğrafya", 4),
        ("Seçmeli Sanat Eğitimi", 1),
    ],
    &[
        ("Seçmeli Matematik", 6),
        ("Seçmeli Türk Dili ve Edebiyatı", 5),
        ("Seçmeli Tarih", 4),
        ("Seçmeli Coğrafya", 4),
        ("Matematik Uygulamaları", 2),
        ("Seçmeli Sanat Eğitimi", 1),
        ("Seçmeli Spor Eğitimi", 2),
    ],
];

fn lessons(grade: usize, section: usize) -> impl Iterator<Item = (&'static str, usize)> {
    let electives = match grade {
        0 | 1 => FREE[grade],
        _ if section.is_multiple_of(2) => SCIENCE[grade - 2],
        _ => MIXED[grade - 2],
    };
    COMMON.iter().map(move |&(name, hours)| (name, hours[grade])).filter(|&(_, hours)| hours > 0).chain(electives.iter().copied())
}

/// 5 saat için 2+2+1.
fn split(hours: usize) -> Vec<usize> {
    let mut blocks = vec![2; hours / 2];
    blocks.extend((hours % 2 == 1).then_some(1));
    blocks
}

fn room(lesson: &str) -> Option<&'static str> {
    match lesson {
        "Beden Eğitimi ve Spor" | "Seçmeli Spor Eğitimi" => Some("Spor salonu"),
        "Seçmeli Bilişim Teknolojileri" => Some("Bilgisayar laboratuvarı"),
        _ => None,
    }
}

const FIRST: [&str; 24] = [
    "Ayla", "Bora", "Cem", "Derya", "Ekin", "Figen", "Gökhan", "Hale", "Işık", "Jale", "Kaan", "Lale", "Mert", "Nil", "Onur", "Pelin",
    "Rana", "Selim", "Şule", "Tuna", "Umut", "Vildan", "Yalın", "Zerrin",
];
const LAST: [&str; 23] = [
    "Acar", "Bulut", "Çetin", "Duman", "Erdem", "Güler", "Kara", "Koç", "Kurt", "Okur", "Öztürk", "Polat", "Sarı", "Sezer", "Taş", "Tekin",
    "Toprak", "Uçar", "Uysal", "Ünal", "Yavuz", "Yıldız", "Zengin",
];

/// Aynı öğretmenin verebildiği dersler. Rehberlik gibi herkesin verebildikleri için `None`.
fn branch(lesson: &str) -> Option<&str> {
    Some(match lesson.trim_start_matches("Seçmeli ") {
        "Rehberlik ve Yönlendirme" => return None,
        "Matematik Uygulamaları" => "Matematik",
        "Fen Bilimleri Uygulamaları" => "Fizik",
        "T.C. İnkılap Tarihi ve Atatürkçülük" => "Tarih",
        "Sağlık Bilgisi ve Trafik Kültürü" => "Biyoloji",
        "Sanat Eğitimi" => "Görsel Sanatlar",
        "Spor Eğitimi" => "Beden Eğitimi ve Spor",
        other => other,
    })
}

/// Bir öğretmenin haftada en çok saati.
const MOST: usize = 24;

/// Bir sınıfın aynı branştan dersleri. Hepsi tek öğretmene verilir.
struct Bundle {
    courses: Vec<usize>,
    hours: usize,
}

fn least(loads: &[usize]) -> usize {
    (0..loads.len()).min_by_key(|&teacher| loads[teacher]).expect("en az bir öğretmen var")
}

/// Büyükten küçüğe sıralı ders kümelerini her seferinde en az yüklü öğretmene verir. Birine çok düşerse `None`.
fn spread(bundles: &[Bundle], teachers: usize) -> Option<Vec<usize>> {
    let mut loads = vec![0; teachers];
    for bundle in bundles {
        let teacher = least(&loads);
        loads[teacher] += bundle.hours;
    }
    loads.iter().all(|&load| load <= MOST).then_some(loads)
}

const BELLS: [[&str; 2]; 8] = [
    ["08:30", "09:10"],
    ["09:20", "10:00"],
    ["10:10", "10:50"],
    ["11:00", "11:40"],
    ["12:25", "13:05"],
    ["13:15", "13:55"],
    ["14:05", "14:45"],
    ["14:55", "15:35"],
];

pub fn school(classes: usize, seed: u64) -> SchoolFile {
    let mut rng = Rng::new(seed);
    let hours = 8;
    let mut file = SchoolFile {
        days: DAYS.map(String::from).to_vec(),
        hours,
        lunch: Some(4),
        bells: BELLS.map(|time| time.map(String::from)).to_vec(),
        rooms: vec![
            RoomFile { name: "Spor salonu".into(), count: 1 + classes / 12 },
            RoomFile { name: "Bilgisayar laboratuvarı".into(), count: 1 },
        ],
        ..SchoolFile::default()
    };
    let mut names: Vec<String> =
        (0..FIRST.len() * LAST.len()).map(|i| format!("{} {}", FIRST[i % FIRST.len()], LAST[i % LAST.len()])).collect();
    rng.shuffle(&mut names);

    let mut branches: Vec<(&str, Vec<Bundle>)> = Vec::new();
    // Rehberlik saatleri ve o sınıfın dersleri.
    let mut guidance: Vec<(usize, std::ops::Range<usize>)> = Vec::new();
    for number in 0..classes {
        let grade = number * 4 / classes;
        let section = (0..number).filter(|&other| other * 4 / classes == grade).count();
        let class = format!("{}-{}", 9 + grade, char::from(b'A' + section as u8));
        file.classes.push(ClassFile { name: class.clone(), kind: Some("anadolu".into()), ..ClassFile::default() });
        let first = file.courses.len();
        for (name, hours) in lessons(grade, section) {
            let course = file.courses.len();
            file.courses.push(CourseFile {
                name: name.into(),
                classes: vec![class.clone()],
                teachers: Vec::new(),
                room: room(name).map(String::from),
                blocks: split(hours),
            });
            let Some(own) = branch(name) else {
                guidance.push((course, first..first));
                continue;
            };
            let at = branches.iter().position(|(other, _)| *other == own).unwrap_or_else(|| {
                branches.push((own, Vec::new()));
                branches.len() - 1
            });
            match branches[at].1.last_mut() {
                Some(bundle) if bundle.courses[0] >= first => {
                    bundle.courses.push(course);
                    bundle.hours += hours;
                }
                _ => branches[at].1.push(Bundle { courses: vec![course], hours }),
            }
        }
        guidance[number].1.end = file.courses.len();
    }

    // Öğretmenlerin haftalık saatleri.
    let mut loads: Vec<usize> = Vec::new();
    for (_, mut bundles) in branches {
        bundles.sort_by_key(|bundle| std::cmp::Reverse(bundle.hours));
        let total: usize = bundles.iter().map(|bundle| bundle.hours).sum();
        let teachers =
            (total.div_ceil(MOST)..).find(|&teachers| spread(&bundles, teachers).is_some()).expect("tek sınıfın saati bir öğretmene sığar");
        let first = loads.len();
        for _ in 0..teachers {
            file.teachers.push(TeacherFile { name: names.pop().expect("ad yetmedi"), ..TeacherFile::default() });
            loads.push(0);
        }
        for bundle in &bundles {
            let teacher = first + least(&loads[first..]);
            loads[teacher] += bundle.hours;
            for &course in &bundle.courses {
                file.courses[course].teachers.push(file.teachers[teacher].name.clone());
            }
        }
    }
    // Rehberliği, sınıfa zaten derse giren ve saati en az olan öğretmen üstlenir.
    let mut guides = vec![false; loads.len()];
    for (course, own) in guidance {
        let mut found: Vec<usize> = own
            .filter_map(|other| file.courses[other].teachers.first())
            .filter_map(|name| file.teachers.iter().position(|teacher| teacher.name == *name))
            .collect();
        found.sort_by_key(|&teacher| (guides[teacher], loads[teacher]));
        let teacher = found[0];
        guides[teacher] = true;
        loads[teacher] += 1;
        file.courses[course].teachers.push(file.teachers[teacher].name.clone());
    }

    for (teacher, load) in file.teachers.iter_mut().zip(loads) {
        let day = rng.below(DAYS.len());
        if load <= 20 && rng.chance(35) {
            teacher.closed = (day * hours..(day + 1) * hours).collect();
        } else if load <= 22 && rng.chance(50) {
            teacher.free_days = 1;
        }
        if rng.chance(30) {
            teacher.avoided = (0..DAYS.len()).map(|day| day * hours + if day % 2 == 0 { 0 } else { hours - 1 }).collect();
        }
    }
    file
}
