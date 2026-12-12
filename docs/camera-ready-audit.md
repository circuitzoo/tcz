# AAAI-27 camera-ready synchronization audit

## A. Executive summary

This audit compares the supplied camera-ready paper, bibliography, and supplement with the release descended from `434b0dd`. The rebuilt database preserves the valid nondeterministic and unambiguous common-order simulations. It leaves the withdrawn decision simulation and the unsupported IP size bounds open. The operation statuses and the published overview counts agree with the rebuilt database. The supplied sources were preserved. The remaining author edits and the publication checks are listed below.

## B. Mathematical claim inventory

In the table, `A → B` lists the source first. The paper's order notation for the same size upper bound is `B ≤ A`.

| Manuscript result | Zoo location and disposition |
| --- | --- |
| §§3.1–3.3 and Appendix A–B, including the singleton-class proposition | `definitions.tex` and `languages.tex` describe the finite encodings, compatible stages, membership, quantifiers and operation domains. Identifying a language with its singleton class is a convention, so it has no matrix cell. Fixed members use finite structural encodings. |
| §4 and Appendix C, transitivity, contraposition, transfer, and the operation lemmas | Audited both the Datalog and witness implementations. The compiler implications, 26 intra-language lemmas and the fixed-vtree d-SDNNF CT and SE example are addressed in D. |
| Theorem 1 and Appendix D | `succinctness.tex` records SDNNF → nOBDD and d-SDNNF → uOBDD, including the fixed-vtree to fixed-order rows. The unrestricted claims also have independent published proofs. The common-order argument retains earlier orientations and counts light edges in stages; the ordered output includes a finite restriction of one order for each source vtree. The constructive bound is quasipolynomial in the joint encoding. The current time matrix records the polynomial-time question. |
| Theorem 2 and Appendix E | `succinctness.tex` records cSDD → FBDD and fixed-vtree cSDD → FBDD as unconditional no-quasipolynomial size bounds. GWS has `n` data and `2n+2` selector variables. Weight primes form a partition, selector-literal subs are inequivalent, and conditioning the selectors yields the FBDD-hard weighted-sum function. The data and selector subtrees give a compatible single source vtree. SDD inherits the lower bound by inclusion. Compression and trimming are distinguished in `languages.tex`. |
| Theorem 3, rectangle and disjoint rectangle covers | The cover characterizations support the lower bounds in the following rows. The Zoo has no operation or language pair for communication-complexity measures. |
| Theorem 4, first corollary and Appendix F.1 | The OBDD → fixed-vtree SDNNF certificate uses interleaved equality across a balanced split of each target vtree. Every pairing of the 16 unrestricted sources and 11 listed targets gives an unconditional no-quasipolynomial entry, through the stated size sandwich or an independent stronger proof. Fixed-vtree SDD follows by inclusion as well. |
| §8, structured bounded disjunction and Appendix F.3 | The first bounded-disjunction batch uses the monochromatic row and column functions. Each has a small OBDD in a suitable order; the output has an exponential SDNNF lower bound from the mixed-row or mixed-column fooling set. The size sandwich justifies the nine listed unrestricted instances. |
| §8, deterministic bounded disjunction | A second batch uses the Sauerhoff functions and the d-DNNF lower bound. The instantiated d-DNNF and uFBDD rows are unconditional. The argument also reaches dec-DNNF and FBDD via independently recorded size inclusions. Earlier literature proves the underlying output lower bound. |
| §9, bounded conjunction and Appendix F.2 | The bounded-conjunction batch uses row-exactly-one and column-exactly-one OBDDs, each in its own order. Their conjunction is the permutation-matrix function with exponential DNNF size. The two size selectors certify the 15 listed unrestricted instances. Fixed-order and fixed-vtree positive bounded-conjunction results use compatible inputs. |
| Appendix F.4, singleton forgetting | Three batches retain the six negative entries with distinct witnesses. For d-DNNF, dec-DNNF and uFBDD, use a fresh decision over the Sauerhoff inputs. For fixed-vtree d-SDNNF and fixed-order uOBDD, use the unambiguous DNF witnesses with one leading selector in a fixed order. For fixed-vtree dec-SDNNF, the four-variable disjunction cannot respect the balanced witness vtree after forgetting the selector. The unrestricted dec-SDNNF singleton result remains open. |
| Appendix G.1–G.2, unbounded conjunction and disjunction | The clause/term-size arguments justify 14 listed unrestricted conjunction rows and seven listed fixed disjunction rows. Additional recorded instances use the same size argument in a right-linear member, the unrestricted size lower bound, or a fixed-member bounded-operation obstruction. One tractable binary operation does not establish an arbitrary-arity transformation. |
| Appendix G.3, forgetting | The nine Zoo instances use a shared source order with reserved selector variables and independent DNF lower bounds. The supplied appendix's variable-order choice needs the uniformity correction in the [manuscript edits](camera-ready/manuscript-edits.md). The generic conditional hardness reduction applies directly to the CNF and NNF encodings, both of which accept a CNF input. |
| Appendix H, prior literature and operation entries | Compared all 240 query cells, 240 transformation cells and 900 succinctness cells, including the diagonal. The operation values agree. The 24 size differences are recorded in C. Conditional entries retain their stated premises, including `P ≠ NP`, `P = BPP`, and noncollapse of the polynomial hierarchy. |

The reverse audit covered the uses of `kahdian2027tractable` in the semantic LaTeX and the corresponding certificate dependencies. The contextual uses concern representation definitions, vtrees, tractability, SDD partitions and compression, and the fixed-order inclusion. The size witnesses are Theorems 1, 2 and 4 and their supplement proofs. The authored transformation proofs are the batch families above and the elementary nFBDD/nOBDD disjunction and forgetting constructions, whose correctness follows from adding a nondeterministic root or replacing a decision on each projected variable by an OR. A fixed-order disjunction uses inputs in the same order. The corresponding cells remain intact. Rebuilding discards previously inferred facts before generating new certificates, including indirect proof chains that cite the paper through an authored premise.

## C. Discrepancy log

| Source | Target | Result in the rebuilt Zoo |
| --- | --- | --- |
| dec-SDNNF | OBDD | Quasipolynomial size open. Polynomial size independently ruled out. |
| fixed-vtree dec-SDNNF | OBDD and fixed-order OBDD | Quasipolynomial size open in both. Polynomial size independently ruled out in both. |
| dec-SDNNF | SDD, cSDD, TDD | Both size bounds open. |
| fixed-vtree dec-SDNNF | SDD, fixed-vtree SDD, cSDD, fixed-vtree cSDD, TDD, fixed-vtree TDD | Both size bounds open. |
| IP | d-DNNF, uFBDD, d-SDNNF, fixed-vtree d-SDNNF, uOBDD, fixed-order uOBDD, SDD, fixed-vtree SDD, cSDD, fixed-vtree cSDD, TDD, fixed-vtree TDD | Both size bounds open. The conditional polynomial-time compiler obstructions remain a separate set of results. |

The first four rows account for 12 differing cells. The independent dec-SDNNF lower bounds follow from the polynomial-size obstruction into nFBDD and the containment of OBDDs in nFBDD. Other bounds, including unrestricted dec-SDNNF to fixed-order OBDD, keep their separate witnesses. The disputed deterministic algorithm is stated in Proposition 3.9. The reverse linear simulations and the independent polynomial lower bound in Proposition 3.10 survive. [Amarilli et al.](https://pierre.senellart.com/publications/amarilli2019connecting.pdf)

The IP row accounts for the other 12 differing cells. Snapshot `e2dc147` used a CT query obstruction as the size proof for IP → d-DNNF and reused that conclusion through containment. Commit `06fcf8f` separated the polynomial-time compiler claim from the size bound. The supplied table retained the old size results. The regenerated table draws them from the corrected matrix.

Other corrected discrepancies include CNF implicant testing with tautological clauses, randomized d-DNNF equivalence by weighted signatures, count normalization for unsmoothed d-DNNF, and vtree-preserving SDD restriction. Batch explanations distinguish fixed witnesses, arbitrary arity and polynomial-size versus constructive premises. The graph now distinguishes a bar alone from a bar paired with an open arrow. The old graph assigned the same tip to both cases, which obscured the withdrawn positive results.

## D. Propagator audit

- A positive translation implies a size bound. The proof writer now certifies this implication directly, and composes translation obstructions through certified translation paths. Query obstruction remains a compiler claim, even when a conditional size obstruction also exists. Query transfer and cached query-proof validation require `transP` premises. The rule applies to both directions of query transfer and excludes transformations.
- Positive polynomial bounds imply quasipolynomial bounds. Negative size claims travel opposite the appropriate positive reachability. A quasipolynomial lower bound implies a polynomial lower bound. Authored lower and upper components retain their own assumptions when a cell combines them.
- The candidate engine computes a closure over the loaded premises. Each proof inherits the assumptions of its premises, with unconditional certificates searched first. A conditional batch instance can yield to an unconditional alternative. Batch certificates now expose their concrete selector premises. Contradiction checking is conservative when assumptions are combined and does not decide the consistency of arbitrary assumptions.
- The operation lemma explanations now state their reduction details. Model enumeration implies consistency by timing out at its bound for zero outputs. Bounded means two inputs, and the two De Morgan reductions use representations in the same language. Full forgetting and bounded conjunction use a constructible term representation for conditioning. The rule catalog uses the standard explicit circuit encodings and their declared variable domains.
- For fixed-vtree d-SDNNF, SE is `lemma-forward` from CT and authored bounded conjunction. The CT certificate uses fixed-vtree d-SDNNF → d-SDNNF → d-DNNF with two `transP` premises and authored CT in d-DNNF. The SE comparison counts models over the same variable domain. The proof and its prerequisites are accessible in the operation panel.
- Appendix C groups rules and origins for presentation. The implementation has distinct size and translation atoms, authored/batch/derived provenance, separate clean and dirty passes, and deterministic iteration. A missing witness aborts regeneration. The browser previews draft statuses while validating an edit and publishes current sandbox certificates after the worker responds.

## E. Generated artifacts

| Artifact | Source and destination |
| --- | --- |
| Main succinctness graph | [`camera-ready/main-succinctness-graph.tex`](camera-ready/main-succinctness-graph.tex). The layout retains the paper's 29 selected nodes and direction choices. The statuses are generated. |
| Supplement queries and transformations | [`camera-ready/appendix-queries.tex`](camera-ready/appendix-queries.tex) and [`camera-ready/appendix-transformations.tex`](camera-ready/appendix-transformations.tex), 30 rows each. |
| Supplement size and translation matrices | [`camera-ready/appendix-succinctness.tex`](camera-ready/appendix-succinctness.tex) and [`camera-ready/appendix-translatability.tex`](camera-ready/appendix-translatability.tex), with source columns and target rows. |
| Standalone downloads | `zoo-graph.tex`, `zoo-succinctness-table.tex`, `zoo-translatability-table.tex`, `zoo-queries-table.tex` and `zoo-transformations-table.tex`. The public view exports honor the selected filters. |
| Website and certificate bundle | [`database.json`](../src/lib/data/database.json), rebuilt from the semantic LaTeX by `npm run to-json`. Publication tables and [`zoo-statistics.json`](zoo-statistics.json) regenerate with `npm run generate:publication`. |

## F. Statistics

| Quantity | Before | After |
| --- | ---: | ---: |
| Languages and classes | 30 | 30 |
| Queries / transformations | 8 / 8 | 8 / 8 |
| Size and operation claim units | 2,220 | 2,220 |
| Closed / open | 2,065 / 155 | 2,065 / 155 |
| Explicitly recorded units | 316 | 316 |
| Recorded batch instantiations | 91 | 91 |
| Inferred units | 1,658 | 1,658 |
| Inferred share of closed units | 80.3% | 80.3% |
| Generated size and operation certificates | 1,110 | 1,110 |
| Polynomial-time translation units | 870 | 870 |
| Closed / open translations | 812 / 58 | 812 / 58 |
| Generated translation certificates | 752 | 752 |
| Inferred share of closed translations | 92.6% | 92.6% |

There are two size questions per directed off-diagonal pair and one tractability question per operation and language. A certificate can close two size questions. A recorded batch instantiation is credited to its batch, separately from its later automatically inferred consequences. The translation count has one polynomial-time question per directed pair. The fixed decision simulation exclusion and the IP correction were already reflected in the baseline database, so replacing the stale manuscript table and repairing the certificates changed no counts. The main-paper statistics can stay as written. Inferred coverage measures provenance, and includes established literature results.

## G. Bibliography and attribution

The canonical key is `kahdian2027tractable`. The website About page, README, semantic sources and generated references use the supplied author order, title, AAAI venue, 2027 and forthcoming status. The supplied paper's author block needs the middle initial in Renato L. Geh. The canonical bibliography has two distinct Darwiche 2001 works. The JACM paper concerns DNNF, and the J. Applied Non-Classical Logics paper supports tractable model counting. [DNNF](https://doi.org/10.1145/502090.502091) [Counting](https://doi.org/10.3166/jancl.11.11-34)

All 58 distinct citation keys in the supplied manuscript and supplement resolve in their 71-entry bibliography. All 42 citation keys in the repository's authored LaTeX resolve in its 44-entry bibliography. Normalized titles and reported DOIs did not duplicate within either bibliography.

Verified the scope of the weighted-signature equivalence proof and the fixed-order existential witnesses against the primary sources. The structured nondeterministic simulations also have independent sources for the unrestricted cases. [Darwiche and Huang](https://users.cecs.anu.edu.au/~jinbo/02-d123.pdf) [Vinall-Smeeth](https://ijcai.org/proceedings/2024/398) [Bollig and Buttkus](https://arxiv.org/abs/1802.04544)

## H. Testing and deployment

The public baseline at `434b0dd` passed Chromium checks at 1440×900, 820×1180 and 390×844. PR #146 includes the stable mobile language-column measurement and automatic contribution issues. Its Pages deployment is available in the linked run. [GitHub Actions](https://github.com/circuitzoo/tcz/actions/runs/48940225126)

The audit adds regression assertions for conditional size versus unconditional time obstructions, translation-only inference, invalid cached transfer, independent batch witnesses, and the fixed-vtree d-SDNNF certificate. Browser tests follow the SE and CT premises, switch from query to transformation, inspect time obstructions beside open size entries, and exercise the draft proof and contribution workflows with intercepted GitHub dispatches. The five manuscript fragments compiled in a two-column harness and were rendered for visual review.

An independent traversal of the serialized database checked 1,862 generated certificates and 4,190 structured premise links. Every link resolves, the dependency graph is acyclic, and the certificates preserve dependency assumptions. The canonical-data regression repeats these dependency checks. Of the generated certificates, 447 cite the Zoo paper directly or through their certified dependencies.

Local validation passed the LaTeX and JSON round-trip, publication regeneration, Svelte type check, unit and integration tests, contribution issue round-trip, production build, and the Chrome browser suite at 1440×900, 820×1180 and 390×844. Desktop screenshots covered detailed proofs, sandbox and contribution review. The three viewports covered the graph, query and transformation matrices, filters, About and bibliography. The mobile test repeatedly changes the viewport height while scrolling both operation tables and checks that the language column width stays constant. No test was allowed to open a public issue.

The repository publishes to GitHub Pages from `main`. Its branch rules require an approving review, and auto-merge is disabled. The coordinated audit release uses that pull-request workflow. Public verification of the audit version follows its merge and deployment.

## I. Author action items

Apply the [localized LaTeX and BibTeX replacements](camera-ready/manuscript-edits.md), including the figure, three replacement supplemental tables, and the separate translation table. The author checkout can then resolve the figure and table references and check the seven-page limit with the `aaai2027` style. The supplied text files do not include the complete compilation environment for the paper.

## J. Unresolved questions

The withdrawn quasipolynomial decision simulations and downstream open cells remain research questions. The 12 size bounds from IP need independent size witnesses. The general fixed-class version of Appendix G.3 needs the hard-family hypothesis stated in the replacement. Kept the supplement's existing conditional complexity results under their explicit assumptions. Validation of contributed mathematics and mathematical novelty remains with maintainers.
