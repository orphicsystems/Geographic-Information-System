# Pre-delivery review and qualifier failure

Source 59b8dec83c626a893cbe0487c5d36bb22a91a4e64885a522fbe6c65ac5204160
passed all nine stages (777 Python / 567 Node / 80 Rust), same-host offline
reconstruction, 17 post-reconstruction checks and 212 upstream pins. The maximum
qualifier then failed its exact-artifact-count assertion. Native immutable output
experiment bytes can be deduplicated across attempts; the qualifier must measure
actual membership and check the declared upper bound instead of requiring that
every attempt add a distinct experiment. No maximum-bound pass or archive was
produced for this source. The exact failed log and affected source are preserved.

Separate review found two additional transport/pure-planner guards to add before
delivery: reject diagnostic readbacks in the exported legacy retention planners,
and reject diagnostic metadata that contradicts the original native refusal. The
owner controller already refused its legacy retention methods for this profile.
These checks were absent from this earlier test suite; its passing counts do not
claim they were tested. All changes require a fresh frozen qualification.
