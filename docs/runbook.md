# Private offline investigation

This is an implementation checkpoint, not the T48 release. See the task ledger
and qualification report before making capability claims.

Prerequisites: Rust 1.90.0; Node 24.19.0; Python 3.12.14. The Cargo and npm
lockfiles pin the resolved dependency closure. Python requirements are separately
pinned. Native rendering requires a working supported display/backend; a compile
or headless semantic test is not a graphics qualification.

From the repository root:

```sh
npm ci --ignore-scripts
npm test
npm run typecheck
python3 -m venv .venv
.venv/bin/python -m pip install --require-hashes -r requirements.hashed.lock
.venv/bin/python -m pytest tests/test_contracts.py -q
cargo test --locked --offline --lib
cargo build --locked --offline
```

The first dependency fetch needs approved package-registry connectivity. Offline
commands require the resulting local Cargo cache; this repository is not a
vendored offline dependency bundle. No Julia/custom C++ provider is included.

Start the fixture query service in one terminal:

```sh
npm run serve
```

Then start the native client in another:

```sh
cargo run --locked --offline -p wls-dashboard
```

The service binds only 127.0.0.1:8173 and accepts only bounded fixture reads.
It carries no source credentials and implements no canonical write operations.
Stop it with Ctrl-C. F5 refreshes the native view; cancelling invalidates pending
generations. A failed refresh retains the last valid view and a visible error.
Map/table/inspector selection uses domain IDs; saved in-session selection only
restores against the same projection/release/cutoff, without recomputation.

The separate local fixture artifacts are synthetic author-created text. They
must never be imported as real captures. Production recovery must restore Ledger
references first and rebuild projections second; no recovery by rewriting history.
