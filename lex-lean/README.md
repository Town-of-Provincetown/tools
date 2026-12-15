# Provincetown shellfish pilot

Research snapshot retrieved 13 December 2026. This experiment asks which outcomes depend on how one reads the local size rule. It does not decide whether a harvest is lawful.

## Reproduce

With Lean 4.19.0 installed, run `lean Pilot.lean` from this folder. Only Std is required. The tuple fields are total count, undersized count, state possession test, combined strict test, combined tolerance test. See verification.txt for the recorded run. Edit the #eval list to try another batch. For example, oneSmall 19 means one 0.999-inch quahog plus nineteen exactly one inch thick.

## Trace the translation

* [MGL c. 130 §52](https://malegislature.gov/Laws/GeneralLaws/PartI/TitleXIX/Chapter130/Section52) gives conditional municipal authority. We encode only the first paragraph's protection for a companion or boat operator who is not otherwise active or assisting. A false result leaves licensing undecided. We did not verify the underlying town authorization.
* [322 CMR 6.20(1), (2)(a), (d)–(e)](https://www.mass.gov/doc/322-cmr-6-regulation-of-catches/download) defines a batch by separate container. For wild recreational quahogs in possession, count hinge widths below one inch. Use exact thousandths without rounding. The test 20 × undersized ≤ total avoids rounding percentages. No aquaculture, mixed species, taking in the field or commercial transactions. One undersized among 20 passes. Split those same animals into two containers of ten and one container fails.
* [Provincetown recreational regulations](https://www.provincetown-ma.gov/DocumentCenter/View/210), posted via the [board index](https://www.provincetown-ma.gov/258/Town-Board-Regulations), revised March 29, 2004. Rule 3 says “Quahogs must be one-inch thick”. Both hypotheses treat this as a minimum using state hinge width and apply it to the retained batch. Strict allows zero undersized. The alternative incorporates the state tolerance. Review whether rule 3 governs possession in this way, whether stricter local limits are authorized and whether later amendments or interpretations apply. Gauge, permit, weekly volume, location, closures and time restrictions are outside the size test.
* [General By-Laws](https://www.provincetown-ma.gov/DocumentCenter/View/2424/Complete-General-By-Laws), updated October 5, 2026, §§2-1, 2-3 and Schedule A. The listed $50 falls inside rule 8’s $50–$300 range. That arithmetic does not establish which penalty may be imposed. Rule 8 also mentions revocation.
* [MGL c. 40 §21D](https://malegislature.gov/Laws/GeneralLaws/PartI/TitleVII/Chapter40/Section21D) and §2-3 inform a separate checklist for an assumed violation. The model deliberately requires an established violation for this exercise. It does not specify when notice may issue or model discretion, hearings or payment.

The sources folder contains the retrieved PDFs and first paragraphs of both statutes. Check current official texts before reliance. The source hashes identify the copies used. The proofs concern these definitions only. Before expanding, have local and state reviewers resolve the competing readings and verify effective dates, then preserve both readings as regression tests.

## Pinned Catalog Edition

Pinned to `Town-of-Provincetown/data-catalog` release `v1.0.0` (canonical edition `2026-12-14.1`) in [catalog-pin.json](./catalog-pin.json), indexing `law.source-editions` and `demo.shellfish-cases` alongside all 9 archived `SHA256SUMS` digests.
