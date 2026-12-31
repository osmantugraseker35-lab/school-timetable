//! Denemeler için uydurma okullar. Ders saatleri Anadolu lisesi çizelgesine benzer, adlar uydurmadır.

use crate::rng::Rng;
use crate::school::{ClassFile, CourseFile, RoomFile, SchoolFile, TeacherFile};

const DAYS: [&str; 5] = ["Pazartesi", "Salı", "Çarşamba", "Perşembe", "Cuma"];

type Lesson = (&'static str, &'static [usize], Option<&'static str>);

const LOWER: &[Lesson] = &[
    ("Edebiyat", &[2, 2, 1], None),
    ("Matematik", &[2, 2, 2], None),
    ("İngilizce", &[2, 2], None),
    ("Almanca", &[2], None),
    ("Fizik", &[2], None),
    ("Kimya", &[2], None),
    ("Biyoloji", &[2], None),
    ("Tarih", &[2], None),
    ("Coğrafya", &[2], None),
    ("Din Kültürü", &[2], None),
    ("Beden Eğitimi", &[2], Some("Spor salonu")),
    ("Görsel Sanatlar", &[2], None),
    ("Bilişim", &[2], Some("Bilgisayar laboratuvarı")),
    ("Seçmeli", &[2, 1], None),
    ("Rehberlik", &[1], None),
    ("Trafik", &[1], None),
];

const UPPER: &[Lesson] = &[
    ("Edebiyat", &[2, 2, 1], None),
    ("Matematik", &[2, 2, 2], None),
    ("Seçmeli Matematik", &[2, 2], None),
    ("İngilizce", &[2, 2], None),
    ("Fizik", &[2, 2], None),
    ("Kimya", &[2, 2], None),
    ("Biyoloji", &[2, 2], None),
    ("Tarih", &[2], None),
    ("Din Kültürü", &[2], None),
    ("Felsefe", &[2], None),
    ("Beden Eğitimi", &[2], Some("Spor salonu")),
    ("Rehberlik", &[1], None),
];

const FIRST: [&str; 24] = [
    "Ayla", "Bora", "Cem", "Derya", "Ekin", "Figen", "Gökhan", "Hale", "Işık", "Jale", "Kaan", "Lale", "Mert", "Nil", "Onur", "Pelin",
    "Rana", "Selim", "Şule", "Tuna", "Umut", "Vildan", "Yalın", "Zerrin",
];
const LAST: [&str; 23] = [
    "Acar", "Bulut", "Çetin", "Duman", "Erdem", "Güler", "Kara", "Koç", "Kurt", "Okur", "Öztürk", "Polat", "Sarı", "Sezer", "Taş", "Tekin",
    "Toprak", "Uçar", "Uysal", "Ünal", "Yavuz", "Yıldız", "Zengin",
];

/// Aynı öğretmenin verebildiği dersler.
fn branch(lesson: &str) -> &str {
    match lesson {
        "Seçmeli Matematik" => "Matematik",
        "Seçmeli" | "Trafik" | "Felsefe" | "Rehberlik" => "Felsefe",
        "Coğrafya" => "Tarih",
        other => other,
    }
}

pub fn school(classes: usize, seed: u64) -> SchoolFile {
    let mut rng = Rng::new(seed);
    let hours = 8;
    let mut file = SchoolFile {
        days: DAYS.map(String::from).to_vec(),
        hours,
        lunch: Some(4),
        classes: Vec::new(),
        teachers: Vec::new(),
        rooms: vec![
            RoomFile { name: "Spor salonu".into(), count: 1 + classes / 18 },
            RoomFile { name: "Bilgisayar laboratuvarı".into(), count: 1 },
        ],
        courses: Vec::new(),
    };
    let mut names: Vec<String> =
        (0..FIRST.len() * LAST.len()).map(|i| format!("{} {}", FIRST[i % FIRST.len()], LAST[i % LAST.len()])).collect();
    rng.shuffle(&mut names);

    // Branş, yüklü öğretmen, yükü.
    let mut staff: Vec<(&str, usize, usize)> = Vec::new();
    for number in 0..classes {
        let grade = 9 + number * 4 / classes;
        let section = (0..number).filter(|&other| 9 + other * 4 / classes == grade).count();
        let class = format!("{grade}-{}", char::from(b'A' + section as u8));
        file.classes.push(ClassFile { name: class.clone(), closed: Vec::new() });
        for &(name, blocks, room) in if grade < 11 { LOWER } else { UPPER } {
            let load: usize = blocks.iter().sum();
            let branch = branch(name);
            let teacher = match staff.iter_mut().find(|(own, _, hours)| *own == branch && hours.saturating_add(load) <= 24) {
                Some((_, teacher, hours)) => {
                    *hours += load;
                    *teacher
                }
                None => {
                    file.teachers.push(TeacherFile { name: names.pop().expect("ad yetmedi"), ..TeacherFile::default() });
                    staff.push((branch, file.teachers.len() - 1, load));
                    file.teachers.len() - 1
                }
            };
            file.courses.push(CourseFile {
                name: name.into(),
                classes: vec![class.clone()],
                teachers: vec![file.teachers[teacher].name.clone()],
                room: room.map(String::from),
                blocks: blocks.to_vec(),
            });
        }
    }
    for &(_, teacher, load) in &staff {
        let teacher = &mut file.teachers[teacher];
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
