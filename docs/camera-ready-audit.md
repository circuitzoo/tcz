# AAAI-27 knowledge-base audit

The database omits the quasipolynomial simulation from dec-SDNNF to OBDD and the common-order version from dec-SDNNF_T to OBDD_<. The corresponding size claims were withdrawn. [Amarilli et al., Proposition 3.9](https://pierre.senellart.com/publications/amarilli2019connecting.pdf) states the disputed deterministic case. The Zoo still cites its separate linear simulations in the reverse direction and its polynomial size lower bound in Proposition 3.10.

## Downstream changes

| Source | Target | Quasipolynomial bound | Polynomial bound |
| --- | --- | --- | --- |
| dec-SDNNF | OBDD | Open | Ruled out |
| dec-SDNNF_T | OBDD_<, OBDD | Open | Ruled out |
| dec-SDNNF | SDD, cSDD, TDD | Open | Open |
| dec-SDNNF_T | SDD, SDD_T, cSDD, cSDD_T, TDD, TDD_T | Open | Open |

The three surviving polynomial lower bounds follow from the independent size lower bound from dec-SDNNF_T to nFBDD. A polynomial-size simulation into OBDD or OBDD_< would yield a polynomial-size nFBDD via inclusion. Common-order negative bounds that already existed, including from unrestricted dec-SDNNF to OBDD_<, retain their independent proofs. The polynomial-time translation matrix and the operation statuses have the same coverage as before the withdrawal.

The four positive structured-to-ordered simulations into nOBDD and uOBDD retain separate justifications. The unrestricted cases use [Bollig and Buttkus, Sections 4 and 5](https://arxiv.org/abs/1802.04544). Their original output order can depend on the input circuit. The common-order proofs in the succinctness source specify a vtree leaf-count traversal and measure the input with its vtree included. The unstructured dec-DNNF simulation by FBDDs also has a separate source, [Beame et al.](https://arxiv.org/abs/1309.6815).

## Checks and interpretation

The release checks rebuild from the authored claims, then verify the affected statuses and proof origins. The test suite checks relation directions, separates size from polynomial-time translation, limits transfer to queries, and verifies preservation of assumptions when mixed size claims are projected back to their authored parts. Structural validation checks language, operation and reference identifiers across the generated database. It checks consistency and certificate structure under the encoded rules. Acceptance of contributed proofs, compatibility of stated assumptions, and judgments about originality require human review.

The 2,220-unit paper count covers two size bounds per directed language pair, plus one unit per query or transformation. A single certificate can establish two size units. Recorded batch claims have their own instantiations. Polynomial-time translatability is reported separately with one unit per directed pair. See the generated statistics for all counts.

The legacy meta-compilation notebook and its compiled counts describe an older, local snapshot. They are outside the website and camera-ready artifact generator. The executive summary labels the historical results and omits its stale rankings. Use the release database and tables for current counts. The accepted manuscript and its original theorem numbering are maintained separately from this repository.
