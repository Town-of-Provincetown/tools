import Std

namespace Provincetown

-- MGL c. 130 §52, companion clause only. The licensee is a different person.
structure Companion where
  accompanies : Bool
  operatesBoatFor : Bool
  otherIsLicensed : Bool
  otherwiseActive : Bool
  otherwiseAssists : Bool

def localLicenseDemandBarredByClause (c : Companion) : Bool :=
  (c.accompanies || c.operatesBoatFor) && c.otherIsLicensed &&
  !c.otherwiseActive && !c.otherwiseAssists

theorem passivePilotProtected (a : Bool) :
    localLicenseDemandBarredByClause ⟨a,true,true,false,false⟩ = true := by
  cases a <;> rfl

-- Wild recreational quahogs only. Exact hinge widths in thousandths of an inch.
-- 322 CMR 6.20(1), (2)(a), (e). One nonempty container per batch.
def undersized (width : Nat) : Bool := decide (width < 1000)

structure Batch where
  first : Nat
  rest : List Nat

def total (b : Batch) := b.rest.length + 1
def small (b : Batch) := (b.first :: b.rest).countP undersized
def statePossession (b : Batch) : Bool := decide (20 * small b ≤ total b)

-- Two hypotheses about Town rule 3. Neither decides legal priority.
inductive Reading where
  | strict
  | incorporatesTolerance
  deriving Repr

def townSize (r : Reading) (b : Batch) : Bool :=
  match r with
  | .strict => decide (small b = 0)
  | .incorporatesTolerance => statePossession b

def both (r : Reading) (b : Batch) : Bool :=
  statePossession b && townSize r b

theorem exactlyWhenDifferent (b : Batch) :
    both .strict b ≠ both .incorporatesTolerance b ↔
      0 < small b ∧ 20 * small b ≤ total b := by
  by_cases hs : small b = 0
  · simp [both, townSize, statePossession, hs]
  · have hp : 0 < small b := by omega
    simp [both, townSize, statePossession, hs, hp]

theorem belowTwenty (b : Batch) (h : total b < 20) :
    both .strict b = both .incorporatesTolerance b := by
  apply Classical.byContradiction
  intro hne
  have := (exactlyWhenDifferent b).mp hne
  omega

def oneSmall (others : Nat) : Batch := ⟨999, List.replicate others 1000⟩
example : undersized 1000 = false := by decide
example : statePossession (oneSmall 18) = false := by decide
example : both .strict (oneSmall 19) = false := by decide
example : both .incorporatesTolerance (oneSmall 19) = true := by decide

-- Never pool containers. Splitting one 20-count example into two tens.
def tenFullSize : Batch := ⟨1000, List.replicate 9 1000⟩
example : (statePossession (oneSmall 9) && statePossession tenFullSize) = false := by
  decide

-- General By-Laws Schedule A and recreational rule 8, dollar amounts only.
def scheduleA : Nat := 50
def inRule8Range (dollars : Nat) : Prop := 50 ≤ dollars ∧ dollars ≤ 300
theorem listedAmountWithinRange : inRule8Range scheduleA := by
  unfold inRule8Range scheduleA
  decide

-- MGL c. 40 §21D opening condition and Town §2-3, selected prerequisites only.
-- Each input is independently supplied. No size outcome entails a violation.
structure EnforcementFacts where
  specificPenalty : Bool
  dulyAdopted : Bool
  empoweredOfficer : Bool
  violationEstablished : Bool

def selectedPrerequisites (f : EnforcementFacts) : Bool :=
  f.specificPenalty && f.dulyAdopted && f.empoweredOfficer && f.violationEstablished

theorem requiresSpecificPenalty (f : EnforcementFacts)
    (h : selectedPrerequisites f = true) : f.specificPenalty = true := by
  simp [selectedPrerequisites] at h
  exact h.1.1.1

#eval [oneSmall 18, oneSmall 19, tenFullSize].map fun b =>
  (total b, small b, statePossession b, both .strict b, both .incorporatesTolerance b)
#print axioms exactlyWhenDifferent
#print axioms belowTwenty
end Provincetown
