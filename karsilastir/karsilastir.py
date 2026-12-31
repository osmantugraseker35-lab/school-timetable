# /// script
# requires-python = ">=3.12"
# dependencies = ["ortools>=9.12"]
# ///
"""Çizelgeyi OR-Tools CP-SAT ile karşılaştırır.

    uv run karsilastir/karsilastir.py rastgele 200     # aynı yanıt: program var mı, en iyisi ne kadar
    uv run karsilastir/karsilastir.py okul 12 24 36    # aynı sürede ne kadar iyi program

Kurallar burada baştan yazılmıştır, Rust tarafıyla ortak kod yoktur.
"""

import json
import random
import subprocess
import sys
import tempfile
import time
from concurrent.futures import ThreadPoolExecutor
from itertools import product
from pathlib import Path

from ortools.sat.python import cp_model

ROOT = Path(__file__).resolve().parent.parent
TOOL = next(path for name in ("cizelge.exe", "cizelge") if (path := ROOT / "target" / "release" / name).exists())
GAP, LONE, AVOIDED, MOVED = 2, 1, 3, 20


class FirstSolution(cp_model.CpSolverSolutionCallback):
    def __init__(self):
        super().__init__()
        self.start, self.first = time.perf_counter(), None

    def on_solution_callback(self):
        self.first = self.first or time.perf_counter() - self.start


def cp_sat(school, before=(), seconds=60.0, workers=8):
    """(durum, maliyet, ilk programın bulunma süresi)"""
    m = cp_model.CpModel()
    hours, days = school["saat"], len(school["gunler"])
    slots = range(days * hours)
    lunch = school.get("ogle") or hours
    closed = {"s": {c["ad"]: set(c.get("kapali", [])) for c in school["siniflar"]}}
    closed["o"] = {t["ad"]: set(t.get("kapali", [])) for t in school["ogretmenler"]}
    covering = {}
    starts = {}
    for id, course in enumerate(school["dersler"]):
        people = [("s", name) for name in course["siniflar"]] + [("o", name) for name in course["ogretmenler"]]
        by_day = [[] for _ in range(days)]
        for length in set(course["dagilim"]):
            own = []
            for slot in slots:
                hour = slot % hours
                if hour + length > hours or hour < lunch < hour + length:
                    continue
                span = range(slot, slot + length)
                if any(s in closed[kind][name] for kind, name in people for s in span):
                    continue
                x = starts[id, length, slot] = m.new_bool_var("")
                own.append(x)
                by_day[slot // hours].append(x)
                for s in span:
                    for who in [*people, ("d", course.get("derslik"))]:
                        covering.setdefault((who, s), []).append(x)
            m.add(sum(own) == course["dagilim"].count(length))
        for own in by_day:
            m.add_at_most_one(own)

    for room in school.get("derslikler", []):
        for s in slots:
            m.add(sum(covering.get((("d", room["ad"]), s), [])) <= room.get("adet", 1))

    def busy(who, slot):
        own = covering.get((who, slot), [])
        x = m.new_bool_var("")
        m.add(sum(own) == x)
        return x

    for c in school["siniflar"]:
        for day in range(days):
            open_slots = [s for s in range(day * hours, (day + 1) * hours) if s not in closed["s"][c["ad"]]]
            row = [busy(("s", c["ad"]), s) for s in open_slots]
            for earlier, later in zip(row, row[1:]):
                m.add_implication(later, earlier)

    cost = []
    for t in school["ogretmenler"]:
        working = []
        for day in range(days):
            row = [busy(("o", t["ad"]), day * hours + h) for h in range(hours)]
            works, lone = m.new_bool_var(""), m.new_bool_var("")
            first, last = m.new_int_var(0, hours, ""), m.new_int_var(0, hours, "")
            span = m.new_int_var(0, hours, "")
            m.add_max_equality(works, row)
            for h, x in enumerate(row):
                m.add(first <= h).only_enforce_if(x)
                m.add(last >= h + 1).only_enforce_if(x)
                if day * hours + h in t.get("istemedigi", []):
                    cost.append(AVOIDED * x)
            m.add(span >= last - first)
            m.add(sum(row) >= 2 * works - lone)
            if t.get("gundeEnCok") is not None:
                m.add(sum(row) <= t["gundeEnCok"])
            cost += [GAP * (span - sum(row)), LONE * lone]
            m.add(span >= sum(row))
            working.append(works)
        m.add(sum(working) <= max(0, days - t.get("bosGun", 0)))

    if before:
        old = {(b["ders"], b["boy"], b["yer"]) for b in before}
        cost += [MOVED * x for key, x in starts.items() if key not in old]
        for b in before:
            if b.get("kilitli"):
                key = b["ders"], b["boy"], b["yer"]
                m.add(starts[key] == 1) if key in starts else m.add_bool_or([])

    m.minimize(sum(cost))
    solver = cp_model.CpSolver()
    solver.parameters.max_time_in_seconds = seconds
    solver.parameters.num_workers = workers
    seen = FirstSolution()
    status = solver.solve(m, seen)
    name = {cp_model.OPTIMAL: "en iyi", cp_model.FEASIBLE: "var", cp_model.INFEASIBLE: "yok"}.get(status, "?")
    return name, round(solver.objective_value) if name in ("en iyi", "var") else None, seen.first


def cizelge(school, before=(), seconds=60.0):
    with tempfile.TemporaryDirectory() as folder:
        paths = [Path(folder) / name for name in ("okul.json", "once.json", "program.json")]
        paths[0].write_text(json.dumps(school), encoding="utf8")
        paths[1].write_text(json.dumps({"program": list(before)}), encoding="utf8")
        command = [TOOL, "coz", paths[0], "-s", str(seconds), "-o", paths[2]]
        run = subprocess.run(command + (["--onceki", paths[1]] if before else []), capture_output=True, encoding="utf8")
        if run.returncode in (1, 3):
            return {1: "yok", 3: "?"}[run.returncode], None, None, []
        if run.returncode:
            raise RuntimeError(run.stderr)
        done = json.loads(paths[2].read_text(encoding="utf8"))
    faults = done["kusurlar"]
    cost = GAP * faults["pencere"] + LONE * faults["tekDers"] + AVOIDED * faults["istenmeyen"] + MOVED * faults["tasinan"]
    first = float(run.stderr.split()[0])
    return "en iyi" if done["enIyi"] else "var", cost, first, done["program"]


def random_school(rng):
    days, hours = rng.choice([(3, 5), (4, 5), (5, 5), (5, 6)])
    slots = days * hours
    some = lambda share: sorted(rng.sample(range(slots), int(slots * share)))
    classes = [{"ad": f"S{i}", "kapali": some(rng.choice([0, 0, 0.1]))} for i in range(rng.randint(2, 5))]
    teachers = []
    for i in range(len(classes) + rng.randint(1, 3)):
        teachers.append({"ad": f"Ö{i}", "kapali": some(rng.choice([0, 0, 0.1, 0.2])), "istemedigi": some(0.1)})
        if rng.random() < 0.2:
            teachers[-1]["bosGun"] = 1
        if rng.random() < 0.2:
            teachers[-1]["gundeEnCok"] = rng.randint(3, hours)
    load = dict.fromkeys((t["ad"] for t in teachers), 0)
    courses = []
    for c in classes:
        left = slots - len(c["kapali"]) - rng.choice([0, 1, 3, 5])
        while left > 0:
            blocks = [n for n in rng.choice([[2, 2, 1], [2, 2], [2, 1], [2], [1, 1], [1]]) if n <= left][: days - 1]
            if not blocks or sum(blocks) > left:
                continue
            left -= sum(blocks)
            free = [t for t in teachers if load[t["ad"]] + sum(blocks) <= (slots - len(t["kapali"])) * 0.8]
            teacher = rng.choice(free or teachers)["ad"]
            load[teacher] += sum(blocks)
            courses.append({"ad": f"D{len(courses)}", "siniflar": [c["ad"]], "ogretmenler": [teacher], "dagilim": blocks})
            if rng.random() < 0.1:
                courses[-1]["derslik"] = "salon"
    return {
        "gunler": [f"G{i}" for i in range(days)],
        "saat": hours,
        "ogle": rng.choice([None, 3]),
        "siniflar": classes,
        "ogretmenler": teachers,
        "derslikler": [{"ad": "salon", "adet": 1}],
        "dersler": courses,
    }


def compare(seed):
    rng = random.Random(seed)
    school = random_school(rng)
    before, seen = [], []
    for turn in range(2):
        theirs = cp_sat(school, before, 10, 2)[:2]
        *ours, _, table = cizelge(school, before, 10)
        seen.append((theirs, tuple(ours)))
        if theirs[0] in ("en iyi", "yok") and ours[0] in ("en iyi", "yok"):
            assert theirs == tuple(ours), f"tohum {seed} tur {turn}: CP-SAT {theirs}, çizelge {ours}"
        elif theirs[1] is not None and ours[1] is not None:
            assert ours[0] != "en iyi" or ours[1] <= theirs[1], f"tohum {seed}: {theirs} {ours}"
            assert theirs[0] != "en iyi" or theirs[1] <= ours[1], f"tohum {seed}: {theirs} {ours}"
        else:
            assert "?" in (theirs[0], ours[0]), f"tohum {seed} tur {turn}: CP-SAT {theirs}, çizelge {ours}"
        if not table:
            break
        # İkinci turda bir blok başka yere kilitlenir, gerisinin az oynaması istenir.
        before = [{**block, "kilitli": False} for block in table]
        block = rng.choice(before)
        week = range(len(school["gunler"]) * school["saat"])
        fits = [s for s in week if (s % school["saat"]) + block["boy"] <= school["saat"]]
        lunch = school["ogle"] or school["saat"]
        fits = [s for s in fits if not s % school["saat"] < lunch < s % school["saat"] + block["boy"]]
        block.update(yer=rng.choice(fits), kilitli=True)
    return seen


def main():
    mode, *rest = sys.argv[1:] or ["rastgele"]
    if mode == "rastgele":
        count, first = int(rest[0]) if rest else 100, int(rest[1]) if len(rest) > 1 else 0
        with ThreadPoolExecutor(6) as pool:
            seen = [pair for pairs in pool.map(compare, range(first, first + count)) for pair in pairs]
        sure = [(a, b) for a, b in seen if a[0] in ("en iyi", "yok") and b[0] in ("en iyi", "yok")]
        none = sum(a[0] == "yok" for a, _ in sure)
        print(f"{len(seen)} problem, {len(sure)} kesin yanıt aynı ({none} tanesinde program yok)")
        print(f"yalnız CP-SAT bitirdi: {sum(a[0] in ('en iyi', 'yok') and b[0] in ('var', '?') for a, b in seen)}")
        print(f"yalnız çizelge bitirdi: {sum(b[0] in ('en iyi', 'yok') and a[0] in ('var', '?') for a, b in seen)}")
        return
    for size, seed in product(map(int, rest or ["12", "24"]), (1, 2)):
        text = subprocess.run([TOOL, "ornek", str(size), str(seed)], capture_output=True, encoding="utf8", check=True).stdout
        school = json.loads(text)
        for name, run in (("çizelge", lambda s: cizelge(school, seconds=s)), ("CP-SAT 1", lambda s: cp_sat(school, seconds=s, workers=1)),
                          ("CP-SAT 8", lambda s: cp_sat(school, seconds=s))):
            start = time.perf_counter()
            state, cost, first = run(12.0)[:3]
            first = "-" if first is None else f"{first:.1f} s"
            print(f"{size:3} sınıf tohum {seed}  {name:9} {state:7} maliyet {cost}  ilk {first}  toplam {time.perf_counter() - start:.1f} s", flush=True)


if __name__ == "__main__":
    main()
