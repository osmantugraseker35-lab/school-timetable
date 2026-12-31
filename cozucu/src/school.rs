//! Okulun verisi: dosyadaki adlı hâli ve çözücünün kullandığı numaralı hâli.

use std::collections::{BTreeMap, HashMap};

use serde::{Deserialize, Serialize};

/// Haftadaki yer: `gün * günlük saat + saat`.
pub type Slot = usize;

#[derive(Clone, Debug, Default, Serialize, Deserialize)]
pub struct SchoolFile {
    /// Okulun ve müdürün adı. Yalnızca çıktılarda yazar.
    #[serde(rename = "ad", default, skip_serializing_if = "Option::is_none")]
    pub name: Option<String>,
    #[serde(rename = "mudur", default, skip_serializing_if = "Option::is_none")]
    pub principal: Option<String>,
    #[serde(rename = "gunler")]
    pub days: Vec<String>,
    #[serde(rename = "saat")]
    pub hours: usize,
    /// Öğle arasından önceki ders sayısı. Blok ders arayı aşmaz.
    #[serde(rename = "ogle", default, skip_serializing_if = "Option::is_none")]
    pub lunch: Option<usize>,
    /// Derslerin başlama ve bitme saatleri. Çözücü bakmaz, sayfada ve çıktıda yazılır.
    #[serde(rename = "zil", default, skip_serializing_if = "Vec::is_empty")]
    pub bells: Vec<[String; 2]>,
    /// Nöbet yerleri ve nöbetçiler. Yalnızca sayfa kullanır.
    #[serde(rename = "nobet", default, skip_serializing_if = "Vec::is_empty")]
    pub duties: Vec<DutyFile>,
    #[serde(rename = "siniflar")]
    pub classes: Vec<ClassFile>,
    #[serde(rename = "ogretmenler")]
    pub teachers: Vec<TeacherFile>,
    #[serde(rename = "derslikler", default)]
    pub rooms: Vec<RoomFile>,
    #[serde(rename = "dersler")]
    pub courses: Vec<CourseFile>,
    /// Ders adına göre, mümkünse nereye konacağı.
    #[serde(rename = "tercih", default, skip_serializing_if = "BTreeMap::is_empty")]
    pub wishes: BTreeMap<String, Wish>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(untagged)]
pub enum Wish {
    When(When),
    /// Mümkünse konmayacağı saatler.
    Except(Vec<Slot>),
}

#[derive(Clone, Copy, Debug, Serialize, Deserialize)]
pub enum When {
    #[serde(rename = "sabah")]
    Morning,
    #[serde(rename = "ogledenSonra")]
    Afternoon,
    /// Haftanın ilk ve son günü.
    #[serde(rename = "ilkSonGun")]
    Edges,
}

/// Bir nöbet yeri ve her gün orada nöbet tutanlar.
#[derive(Clone, Debug, Default, Serialize, Deserialize)]
pub struct DutyFile {
    #[serde(rename = "yer")]
    pub place: String,
    #[serde(rename = "kisi", default = "one")]
    pub count: usize,
    #[serde(rename = "gunler", default)]
    pub days: Vec<Vec<String>>,
}

#[derive(Clone, Debug, Default, Serialize, Deserialize)]
pub struct ClassFile {
    #[serde(rename = "ad")]
    pub name: String,
    #[serde(rename = "kapali", default, skip_serializing_if = "Vec::is_empty")]
    pub closed: Vec<Slot>,
    /// Ders saatlerinin alındığı okul türü. Çözücü bakmaz, sayfa için saklanır.
    #[serde(rename = "tur", default, skip_serializing_if = "Option::is_none")]
    pub kind: Option<String>,
}

#[derive(Clone, Debug, Default, Serialize, Deserialize)]
pub struct TeacherFile {
    #[serde(rename = "ad")]
    pub name: String,
    #[serde(rename = "kapali", default, skip_serializing_if = "Vec::is_empty")]
    pub closed: Vec<Slot>,
    /// Mümkünse ders konmasın.
    #[serde(rename = "istemedigi", default, skip_serializing_if = "Vec::is_empty")]
    pub avoided: Vec<Slot>,
    /// Haftada en az bu kadar gün hiç dersi olmasın.
    #[serde(rename = "bosGun", default, skip_serializing_if = "is_zero")]
    pub free_days: usize,
    #[serde(rename = "gundeEnCok", default, skip_serializing_if = "Option::is_none")]
    pub daily: Option<usize>,
    /// Haftada istediği en çok saat ve verebildiği dersler. Dersler dağıtılırken sayfa bakar, çözücü bakmaz.
    #[serde(rename = "haftadaEnCok", default, skip_serializing_if = "Option::is_none")]
    pub weekly: Option<usize>,
    #[serde(rename = "verebildigi", default, skip_serializing_if = "Vec::is_empty")]
    pub teaches: Vec<String>,
    #[serde(rename = "nobetsiz", default, skip_serializing_if = "std::ops::Not::not")]
    pub off_duty: bool,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct RoomFile {
    #[serde(rename = "ad")]
    pub name: String,
    #[serde(rename = "adet", default = "one")]
    pub count: usize,
}

#[derive(Clone, Debug, Default, Serialize, Deserialize)]
pub struct CourseFile {
    #[serde(rename = "ad")]
    pub name: String,
    #[serde(rename = "siniflar")]
    pub classes: Vec<String>,
    #[serde(rename = "ogretmenler")]
    pub teachers: Vec<String>,
    #[serde(rename = "derslik", default, skip_serializing_if = "Option::is_none")]
    pub room: Option<String>,
    /// Haftalık saatin bloklara bölünüşü: 5 saat için `[2, 2, 1]`. Her blok başka güne konur.
    #[serde(rename = "dagilim")]
    pub blocks: Vec<usize>,
}

fn is_zero(number: &usize) -> bool {
    *number == 0
}

fn one() -> usize {
    1
}

/// Bir bloğun haftadaki yeri.
#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord, Hash, Serialize, Deserialize)]
pub struct Placement {
    #[serde(rename = "ders")]
    pub course: usize,
    #[serde(rename = "yer")]
    pub slot: Slot,
    #[serde(rename = "boy")]
    pub len: usize,
    #[serde(rename = "kilitli", default, skip_serializing_if = "std::ops::Not::not")]
    pub locked: bool,
}

impl Placement {
    pub fn slots(self) -> std::ops::Range<Slot> {
        self.slot..self.slot + self.len
    }

    pub fn covers(self, slot: Slot) -> bool {
        self.slots().contains(&slot)
    }

    pub fn same_place(&self, other: &Placement) -> bool {
        (self.course, self.slot, self.len) == (other.course, other.slot, other.len)
    }

    pub fn is_inside(self, school: &School) -> bool {
        self.course < school.courses.len() && self.len > 0 && self.slot < school.slots() && school.fits(self.slot, self.len)
    }
}

#[derive(Clone, Debug)]
pub struct School {
    pub days: usize,
    pub hours: usize,
    pub lunch: Option<usize>,
    pub classes: Vec<Class>,
    pub teachers: Vec<Teacher>,
    pub rooms: Vec<Room>,
    pub courses: Vec<Course>,
    pub day_names: Vec<String>,
    /// Kurulan cümleler İngilizce olsun.
    pub english: bool,
}

/// Arayüz İngilizceyse ilk kalıp, değilse ikincisi.
macro_rules! say {
    ($english:expr, $en:literal, $tr:literal $(, $($arg:tt)*)?) => {
        if $english { format!($en $(, $($arg)*)?) } else { format!($tr $(, $($arg)*)?) }
    };
}
pub(crate) use say;

/// `1 hour`, `3 hours`
pub(crate) fn many(count: usize, one: &str) -> String {
    let ending = if count == 1 {
        ""
    } else if one.ends_with('s') {
        "es"
    } else {
        "s"
    };
    format!("{count} {one}{ending}")
}

#[derive(Clone, Debug)]
pub struct Class {
    pub name: String,
    pub open: Vec<bool>,
    pub courses: Vec<usize>,
}

#[derive(Clone, Debug)]
pub struct Teacher {
    pub name: String,
    pub open: Vec<bool>,
    pub avoided: Vec<bool>,
    pub free_days: usize,
    pub daily: Option<usize>,
    pub courses: Vec<usize>,
}

#[derive(Clone, Debug)]
pub struct Room {
    pub name: String,
    pub count: usize,
    pub courses: Vec<usize>,
}

#[derive(Clone, Debug)]
pub struct Course {
    pub name: String,
    pub classes: Vec<usize>,
    pub teachers: Vec<usize>,
    pub room: Option<usize>,
    /// Büyükten küçüğe.
    pub blocks: Vec<usize>,
    /// Mümkünse konmayacağı saatler.
    pub avoided: Vec<bool>,
}

impl Course {
    pub fn total(&self) -> usize {
        self.blocks.iter().sum()
    }

    /// Bloğun, dersin istenmediği saatlere düşen saatleri.
    pub fn unwanted(&self, block: &Placement) -> usize {
        block.slots().filter(|&slot| self.avoided[slot]).count()
    }

    /// Farklı blok boyları ve her birinden kaç tane olduğu.
    pub fn lengths(&self) -> Vec<(usize, usize)> {
        let mut found: Vec<(usize, usize)> = Vec::new();
        for &len in &self.blocks {
            match found.last_mut() {
                Some((last, count)) if *last == len => *count += 1,
                _ => found.push((len, 1)),
            }
        }
        found
    }
}

impl School {
    pub fn new(file: &SchoolFile) -> Result<School, String> {
        School::read(file, false)
    }

    /// `english` ise hatalar ve sonradan kurulan cümleler İngilizcedir.
    pub fn read(file: &SchoolFile, english: bool) -> Result<School, String> {
        let slots = file.days.len() * file.hours;
        if slots == 0 || file.days.len() > 7 || file.hours > 200 {
            return Err(say!(english, "A week has 1-7 days and a day has 1-200 periods.", "Haftada 1-7 gün, günde 1-200 ders olabilir."));
        }
        if file.lunch.is_some_and(|lunch| lunch == 0 || lunch >= file.hours) {
            return Err(say!(english, "The lunch break must be in the middle of the day.", "Öğle arası günün ortasında bir yerde olmalı."));
        }
        let class_ids = numbered(english, ["class", "sınıf"], file.classes.iter().map(|class| &class.name))?;
        let teacher_ids = numbered(english, ["teacher", "öğretmen"], file.teachers.iter().map(|teacher| &teacher.name))?;
        let room_ids = numbered(english, ["room", "derslik"], file.rooms.iter().map(|room| &room.name))?;

        let marks = |name: &str, slots_marked: &[Slot]| {
            let mut marked = vec![false; slots];
            for &slot in slots_marked {
                *marked.get_mut(slot).ok_or_else(|| {
                    say!(english, "{name}: period number {slot} is outside the week.", "{name}: {slot} numaralı saat haftanın dışında.")
                })? = true;
            }
            Ok::<_, String>(marked)
        };
        let open = |name: &str, closed: &[Slot]| Ok::<_, String>(marks(name, closed)?.into_iter().map(|closed| !closed).collect());

        let mut school = School {
            days: file.days.len(),
            hours: file.hours,
            lunch: file.lunch,
            classes: Vec::new(),
            teachers: Vec::new(),
            rooms: Vec::new(),
            courses: Vec::new(),
            day_names: file.days.clone(),
            english,
        };
        for class in &file.classes {
            school.classes.push(Class { name: class.name.clone(), open: open(&class.name, &class.closed)?, courses: Vec::new() });
        }
        for teacher in &file.teachers {
            school.teachers.push(Teacher {
                name: teacher.name.clone(),
                open: open(&teacher.name, &teacher.closed)?,
                avoided: marks(&teacher.name, &teacher.avoided)?,
                free_days: teacher.free_days,
                daily: teacher.daily,
                courses: Vec::new(),
            });
        }
        school.rooms = file.rooms.iter().map(|room| Room { name: room.name.clone(), count: room.count, courses: Vec::new() }).collect();

        for (id, course) in file.courses.iter().enumerate() {
            let label = format!("{} {}", course.classes.join(", "), course.name);
            let find = |ids: &HashMap<&str, usize>, [en, tr]: [&str; 2], name: &String| {
                ids.get(name.as_str()).copied().ok_or_else(|| {
                    say!(english, "{label}: there is no {en} named \"{name}\".", "{label}: \"{name}\" adlı {tr} tanımlı değil.")
                })
            };
            let mut classes =
                course.classes.iter().map(|name| find(&class_ids, ["class", "sınıf"], name)).collect::<Result<Vec<_>, _>>()?;
            let mut teachers =
                course.teachers.iter().map(|name| find(&teacher_ids, ["teacher", "öğretmen"], name)).collect::<Result<Vec<_>, _>>()?;
            for list in [&mut classes, &mut teachers] {
                list.sort_unstable();
                list.dedup();
            }
            let room = course.room.as_ref().map(|name| find(&room_ids, ["room", "derslik"], name)).transpose()?;
            if classes.is_empty() {
                return Err(say!(english, "{}: has no class.", "{}: sınıfı yok.", course.name));
            }
            if course.blocks.is_empty() || course.blocks.iter().any(|&len| len == 0 || len > file.hours) {
                return Err(say!(
                    english,
                    "{label}: the split must use numbers from 1 to {}.",
                    "{label}: dağılım 1 ile {} arasında sayılardan oluşmalı.",
                    file.hours
                ));
            }
            classes.iter().for_each(|&class| school.classes[class].courses.push(id));
            teachers.iter().for_each(|&teacher| school.teachers[teacher].courses.push(id));
            room.iter().for_each(|&room| school.rooms[room].courses.push(id));
            let mut blocks = course.blocks.clone();
            blocks.sort_unstable_by(|a, b| b.cmp(a));
            let avoided = match file.wishes.get(&course.name) {
                None => vec![false; slots],
                Some(Wish::Except(list)) => marks(&course.name, list)?,
                Some(Wish::When(when)) => {
                    let noon = file.lunch.unwrap_or(file.hours.div_ceil(2));
                    (0..slots)
                        .map(|slot| match when {
                            When::Morning => slot % file.hours >= noon,
                            When::Afternoon => slot % file.hours < noon,
                            When::Edges => ![0, file.days.len() - 1].contains(&(slot / file.hours)),
                        })
                        .collect()
                }
            };
            school.courses.push(Course { name: course.name.clone(), classes, teachers, room, blocks, avoided });
        }
        Ok(school)
    }

    pub fn slots(&self) -> usize {
        self.days * self.hours
    }

    pub fn day_of(&self, slot: Slot) -> usize {
        slot / self.hours
    }

    pub fn day(&self, day: usize) -> std::ops::Range<Slot> {
        day * self.hours..(day + 1) * self.hours
    }

    /// `len` saatlik blok burada başlayabilir mi: güne sığmalı, öğle arasını aşmamalı.
    pub fn fits(&self, slot: Slot, len: usize) -> bool {
        let start = slot % self.hours;
        start + len <= self.hours && self.lunch.is_none_or(|lunch| start >= lunch || start + len <= lunch)
    }

    pub fn load(&self, courses: &[usize]) -> usize {
        courses.iter().map(|&course| self.courses[course].total()).sum()
    }

    /// `9-A Matematik`
    pub fn course_name(&self, course: usize) -> String {
        let course = &self.courses[course];
        let classes: Vec<&str> = course.classes.iter().map(|&class| self.classes[class].name.as_str()).collect();
        format!("{} {}", classes.join("+"), course.name)
    }

    /// Günler dosyada Türkçe adlarıyla durur.
    pub fn day_name(&self, day: usize) -> &str {
        let name = self.day_names[day].as_str();
        match name {
            "Pazartesi" if self.english => "Monday",
            "Salı" if self.english => "Tuesday",
            "Çarşamba" if self.english => "Wednesday",
            "Perşembe" if self.english => "Thursday",
            "Cuma" if self.english => "Friday",
            "Cumartesi" if self.english => "Saturday",
            "Pazar" if self.english => "Sunday",
            _ => name,
        }
    }

    /// `Salı 3. ders`
    pub fn slot_name(&self, slot: Slot) -> String {
        let (day, hour) = (self.day_name(self.day_of(slot)), slot % self.hours + 1);
        say!(self.english, "{day} period {hour}", "{day} {hour}. ders")
    }
}

fn numbered<'a>(english: bool, [en, tr]: [&str; 2], names: impl Iterator<Item = &'a String>) -> Result<HashMap<&'a str, usize>, String> {
    let mut found = HashMap::new();
    for (id, name) in names.enumerate() {
        if name.trim().is_empty() {
            return Err(say!(english, "There is a {en} with no name.", "Adı boş {tr} var."));
        }
        if found.insert(name.as_str(), id).is_some() {
            return Err(say!(english, "The {en} \"{name}\" is listed twice.", "\"{name}\" adlı {tr} iki kez yazılmış."));
        }
    }
    Ok(found)
}
