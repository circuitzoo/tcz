# Localized AAAI-27 manuscript edits

The supplied main paper, bibliography, and supplement were audited as separate files. Apply these replacements to the author checkout. The generated fragments keep the original cross-reference labels.

## Main paper

Use `Renato L. Geh` in the author block. Leave the current statistics in §4.1 as written. Remove the commented statistics from the old snapshot if that source will be distributed.

In §4.1 replace the sentence beginning “Each result comes with” with this sentence.

```latex
Entries show their available justifications, citations, and assumptions.
```

In §4.3 replace the paragraph beginning “By means of an automatically drafted” with this paragraph.

```latex
Sandbox submissions open a GitHub issue. Maintainers review the mathematical
justifications and references and can prepare a pull request. Contributors
may also submit pull requests directly.
```

In the lead-in to §5 replace the first two sentences beginning “While building the Zoo” with this text.

```latex
Propagation recovers consequences of recorded facts, including results already
in the literature. In the remainder of this paper we give mathematical
arguments for additional results, largely by leveraging known techniques.
```

Replace the complete figure carrying `fig:graph` with the following input. The new figure retains the selected 29 nodes, the existing position and direction choices, and the `0.47\textwidth` width. Its caption adds the key. The shortened prose above offsets part of that cost; the authors should verify the seven-page limit in their AAAI project.

```latex
\input{camera-ready/main-succinctness-graph}
```

## Supplement

Replace the complete floats carrying `tab:queries`, `tab:transformations`, and `tab:succinctness` with the corresponding inputs. Keep the individual operation definitions and `full-tables` section label. Insert the separate polynomial-time translatability table at the end of that section, if the supplemental page budget allows.

```latex
\input{camera-ready/appendix-queries}
\input{camera-ready/appendix-transformations}
\input{camera-ready/appendix-succinctness}
\input{camera-ready/appendix-translatability}
```

The fragments use `amsmath`, `amssymb`, `graphicx`, `tikz`, and the TikZ libraries `arrows.meta`, `shapes.geometric`, and `backgrounds`. Copy the fragments into the author project's `camera-ready/` folder or update the input paths.

In Appendix C, after introducing the Datalog closure and before presenting certificate selection, add the following. The compact rules and pseudocode can remain.

```latex
The implementation keeps separate atoms for size bounds and polynomial-time
translations. Translation implies the corresponding size bound. Query transfer
and query-based obstructions use translation alone and preserve the query's
declared variable domain. Transformations require output in the original
language or fixed member. Operation lemmas use the standard encodings, with
efficient access to variables and representations of constants and terms.
The proof writer combines the assumptions of its premises, prefers an
unconditional certificate, and rejects a rebuild if a candidate lacks a
certificate. The implementation also tracks batch instantiations as a
distinct provenance and records their applicable selector premises.
```

In Appendix G.3, the current proof changes the source order with the input, which does not justify a uniform polynomial bound from a class relation. Replace the theorem and proof with the following. The corollary and selector-chain figure remain valid.

```latex
\begin{theorem}\label{thm:forgetting}
Suppose $L \leq \langfam{OBDD}{<}$, and there is a family of DNFs on a fixed
infinite set of data variables with no polynomial size bound in $L$ or, for
a class $L$, in any of its members. If infinitely many other variables are
available, $L$ does not support polynomial-time forgetting.
\end{theorem}

\begin{proof}
Fix a total order in which the reserved selector variables precede the
data variables. Represent each term in data order and combine them with
the selector chain of \Cref{fig:selector-obdd}. All the resulting diagrams
respect this single fixed order and have polynomial size. The class relation
therefore gives one target language and a single polynomial bound on their
sizes. Forgetting the selectors in polynomial time in that target language
would yield polynomial-size representations of the hard DNF family, a
contradiction.
\end{proof}

For the targets in the following corollary the DNF lower bounds already
hold for the corresponding unrestricted language, so renaming the hard
family to the data variables preserves the bounds.
```

In Appendix F.4, replace “bounded existential quantification” in the corollary statement with “singleton forgetting” to name the operation used in the tables. Its proof remains applicable.

## Bibliography

The Zoo uses the following entry. Add it to the manuscript bibliography only if the paper cites itself. The supplied bibliography's existing citation keys for prior work can stay as they are.

```bibtex
@inproceedings{kahdian2027tractable,
  author    = {Kahdian, David and
               Broadrick, Oliver and
               Geh, Renato L. and
               Van den Broeck, Guy},
  title     = {A Tractable Circuit Zoo},
  booktitle = {Proceedings of the AAAI Conference
               on Artificial Intelligence},
  year      = {2027},
  note      = {Forthcoming}
}
```
