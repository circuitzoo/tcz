# tractable-circuit-zoo
Boolean functions are one of the most basic objects in computer science, with countless applications demanding their efficient representation, manipulation, and querying. However, the succinctness of a representation is usually in tension with its tractability for manipulation and querying. The tractable circuit zoo catalogs known representation languages together with their relations in terms of succinctness and tractability. While research in the area spans many decades, lots of progress has been made just recently, and much work remains. We hope the zoo may serve as an open source survey of the area that grows as our understanding does.

Visit the zoo at https://circuitzoo.net/

## Cite the Zoo

David Kahdian, Oliver Broadrick, Renato L. Geh, and Guy Van den Broeck.
**A Tractable Circuit Zoo.** AAAI Conference on Artificial Intelligence (AAAI-27), 2027. Accepted, forthcoming.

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

## Contributing

Try a change in Sandbox, select **Review**, then select **Contribute**. The Zoo
bot opens a public GitHub issue. Include a justification and references. Maintainers review the
mathematics and can run **Process Data Contribution** with the issue number to
prepare a pull request. The propagator supplies additional inferences and
consistency checks. Striped cells indicate inferred entries, including results
already in the literature.

## Regenerating publication material

Run `npm ci` with Node 24, then `npm run to-json` to import the semantic
LaTeX and regenerate the database and certificates. Run `npm run generate:publication`
to regenerate the standalone exports, claim statistics, and [camera-ready figure
and tables](docs/camera-ready/). The deployed website uses the same database.
`npm run latex:roundtrip` verifies the LaTeX and JSON exchange. See the
[camera-ready audit](docs/camera-ready-audit.md) for manuscript integration.
