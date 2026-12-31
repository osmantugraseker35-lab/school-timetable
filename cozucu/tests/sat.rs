//! Çözücü, küçük rastgele problemlerde bütün atamaları deneyen kaba kuvvetle karşılaştırılır.

use cizelge::rng::Rng;
use cizelge::sat::{Lit, Outcome, Solver};

struct Problem {
    clauses: Vec<Vec<Lit>>,
    sums: Vec<(Vec<(Lit, u32)>, u64)>,
}

impl Problem {
    fn holds(&self, bits: u32) -> bool {
        self.clauses.iter().all(|clause| clause.iter().any(|&lit| truth(lit, bits)))
            && self.sums.iter().all(|(terms, bound)| {
                terms.iter().filter(|(lit, _)| truth(*lit, bits)).map(|(_, weight)| u64::from(*weight)).sum::<u64>() <= *bound
            })
    }

    fn possible(&self, vars: usize, assumptions: &[Lit]) -> bool {
        (0..1u32 << vars).any(|bits| assumptions.iter().all(|&lit| truth(lit, bits)) && self.holds(bits))
    }
}

fn truth(lit: Lit, bits: u32) -> bool {
    (bits >> lit.var() & 1 == 1) == lit.is_positive()
}

fn sample(rng: &mut Rng, vars: &[Lit], count: usize) -> Vec<Lit> {
    let mut chosen = vars.to_vec();
    rng.shuffle(&mut chosen);
    chosen.truncate(count);
    chosen.into_iter().map(|lit| if rng.chance(50) { lit } else { !lit }).collect()
}

#[test]
fn agrees_with_brute_force() {
    let (mut sat, mut unsat) = (0, 0);
    for seed in 0..4000 {
        let mut rng = Rng::new(seed);
        let mut solver = Solver::new();
        let vars: Vec<Lit> = (0..4 + rng.below(9)).map(|_| solver.new_var()).collect();
        let mut problem = Problem { clauses: Vec::new(), sums: Vec::new() };
        let (clauses, sums) = (rng.below(4 * vars.len()), rng.below(5));

        // Çözmeler arasında da kural eklenir, sınırlar daralır.
        for round in 0..4 {
            for _ in 0..clauses / (round + 1) {
                let count = 1 + rng.below(3) + usize::from(round == 0);
                let clause = sample(&mut rng, &vars, count);
                solver.add_clause(&clause);
                problem.clauses.push(clause);
            }
            for _ in 0..sums {
                let count = 2 + rng.below(vars.len() - 1);
                let heaviest = 1 + rng.below(4);
                let terms: Vec<(Lit, u32)> =
                    sample(&mut rng, &vars, count).into_iter().map(|lit| (lit, 1 + rng.below(heaviest) as u32)).collect();
                let whole: u32 = terms.iter().map(|(_, weight)| weight).sum();
                let bound = rng.below(whole as usize + 1) as u64;
                assert_eq!(solver.add_sum(terms.clone(), bound), problem.sums.len());
                problem.sums.push((terms, bound));
            }
            if !problem.sums.is_empty() && rng.chance(50) {
                let at = rng.below(problem.sums.len());
                problem.sums[at].1 = problem.sums[at].1.saturating_sub(1);
                solver.tighten(at, problem.sums[at].1);
            }

            let count = rng.below(5);
            let assumptions = sample(&mut rng, &vars, count);
            let outcome = solver.solve(&assumptions, u64::MAX / 2);
            if problem.possible(vars.len(), &assumptions) {
                sat += 1;
                assert_eq!(outcome, Outcome::Sat, "tohum {seed}");
                let bits = solver.model.iter().enumerate().map(|(var, &value)| u32::from(value) << var).sum();
                assert!(problem.holds(bits) && assumptions.iter().all(|&lit| truth(lit, bits)), "tohum {seed}");
            } else {
                unsat += 1;
                assert_eq!(outcome, Outcome::Unsat, "tohum {seed}");
                assert!(solver.core.iter().all(|lit| assumptions.contains(lit)), "tohum {seed}");
                assert!(!problem.possible(vars.len(), &solver.core), "tohum {seed}: çekirdek yetmiyor");
            }
        }
    }
    assert!(sat > 2000 && unsat > 2000, "{sat} {unsat}");
}

/// Rastgele 3-SAT'ın en zor bölgesi: yeniden başlatma, ayıklama ve uzun öğrenmeler burada çalışır.
#[test]
fn hard_random_formulas_are_solved_correctly() {
    for seed in 0..12 {
        let mut rng = Rng::new(seed);
        let mut solver = Solver::new();
        let vars: Vec<Lit> = (0..170).map(|_| solver.new_var()).collect();
        let planted: Vec<bool> = vars.iter().map(|_| rng.chance(50)).collect();
        let mut clauses = Vec::new();
        while clauses.len() < 720 {
            let clause = sample(&mut rng, &vars, 3);
            // Çiftlerde gizli bir çözüm bırakılır, yanıtın Sat olduğu baştan bilinir.
            if seed % 2 == 1 || clause.iter().any(|lit| planted[lit.var()] == lit.is_positive()) {
                solver.add_clause(&clause);
                clauses.push(clause);
            }
        }
        match solver.solve(&[], u64::MAX / 2) {
            Outcome::Sat => assert!(clauses.iter().all(|clause| clause.iter().any(|&lit| solver.is_true(lit)))),
            outcome => assert!(seed % 2 == 1 && outcome == Outcome::Unsat, "tohum {seed}"),
        }
    }
}

/// 21 dersi 20 saate sığdırmak: yan tümcelerle üstel sürer, toplam kısıtıyla hemen biter.
#[test]
fn too_many_lessons_for_the_week() {
    let mut solver = Solver::new();
    let slots: Vec<Lit> = (0..20).map(|_| solver.new_var()).collect();
    let mut covering = vec![Vec::new(); 20];
    for _ in 0..21 {
        let starts: Vec<Lit> = slots.iter().map(|_| solver.new_var()).collect();
        solver.add_clause(&starts);
        for (at, &start) in starts.iter().enumerate() {
            covering[at].push(start);
        }
    }
    for (at, lessons) in covering.iter().enumerate() {
        solver.add_at_most(lessons, 1);
        let mut either = lessons.clone();
        either.push(!slots[at]);
        solver.add_clause(&either);
        lessons.iter().for_each(|&lesson| solver.add_clause(&[!lesson, slots[at]]));
    }
    solver.add_at_least(&slots, 21);
    assert_eq!(solver.solve(&[], 100), Outcome::Unsat);
}
