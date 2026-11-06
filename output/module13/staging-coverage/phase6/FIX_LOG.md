# Local correction record

November 6, 2026. All items below occurred during local preparation; no invalid
migration or failing candidate was applied to the hosted project.

- The first discovery connection failed certificate trust validation. Running
  Node with the installed system CA trust resolved it; TLS verification was not
  disabled. Initial read-only discovery attempts were retried before the final
  inventory was saved. The new Metrics table also required a safe metadata/status
  projection instead of an empty include list.
- Adapter fixtures initially omitted link-target metadata and confused a table
  list URL with a single-row URL. Fixture shapes/path matching were corrected;
  runtime schema and response validation were retained.
- Local SQL compilation caught unparenthesized CASE expressions and literal-dollar
  replacement handling in the preparation helper. The helper now uses literal
  replacement callbacks. The final full SQL bundle passed installation and actual
  publication/authorization tests before being offered for later operator use.
- SQL fixtures needed to reset their local client data and expire a deliberately
  failed prior reservation before starting a different scenario. Production lease
  and replacement protections were not relaxed.
- An initial browser helper clicked ordinary Refresh while expecting the search
  fixture to open. It timed out waiting for candidate radios. The corrected helper
  explicitly opens company-match review, then tests selection/replacement. The
  original failing observation is retained in `browser/initial-attempt.json`.
- Typecheck caught an over-narrow fixture tuple index. The fixture type was fixed;
  final typecheck and changed-file lint passed.
- Rommel then clarified that empty tables should stay out of this release and
  confirmed lead-phone uncertainty. The prepared active prospect sources were
  narrowed to populated Solar and RHIE_Companies, while scraped phones remain
  visible as source data. Final probes/tests reflect that scope.

Final passing results and honest live/fixture boundaries are recorded in
`validation.json`. Historical November 5 production evidence is separate from
this locally prepared expansion.
