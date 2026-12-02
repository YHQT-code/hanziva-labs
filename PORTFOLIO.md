# HANZIVA Labs Portfolio & Governance

Updated: 2026-12-01 (UTC 2026-12-02)

HANZIVA Labs builds local-first, MIT-licensed open-source tools. To keep maintenance sustainable and give external users a clear entry point, all public repositories are classified into three tiers with explicit scope and release rules.

## 1. Portfolio Tiers

### Tier 1 — Primary Focus: Local-First Data & Verifiable Delivery
These repositories form HANZIVA Labs' core technical identity and receive active maintenance, packaging, and adoption effort.

| Repository | Role | Current Status |
| --- | --- | --- |
| [hanziva-datakit](https://github.com/YHQT-code/hanziva-datakit) | Flagship local-first workbench for cleaning, validating, and reconciling tabular data | Public preview `v0.5.0` (core feature development paused pending external trial feedback) |
| [hanziva-labs](https://github.com/YHQT-code/hanziva-labs) | Web catalog plus zero-install browser/CLI/Action CSV tools (`DataKit CSV Compare` & `CSV Join Audit`) | Active; also serves as the single home for lightweight web utilities (do not split further) |
| [csv-review-starter](https://github.com/YHQT-code/csv-review-starter) | Ready-to-clone GitHub Actions template for CSV diff & join safety checks in PRs | Active |
| [gh-csv-compare](https://github.com/YHQT-code/gh-csv-compare) | GitHub CLI extension comparing keyed CSV files across Git revisions | Active (`v0.1.1`) |
| [hanziva-bundlediff](https://github.com/YHQT-code/hanziva-bundlediff) | Browser, Node CLI, Go binary, and GitHub Action for FileLedger manifest & folder diffs | Active (`v0.4.0` / `go/v0.1.0`) |
| [hanziva-fileledger](https://github.com/YHQT-code/hanziva-fileledger) | Deterministic SHA-256 manifests for file deliveries (Python CLI + Homebrew) | Active (`v0.1.0`) |
| [hanziva-runreceipt](https://github.com/YHQT-code/hanziva-runreceipt) | Reproducible command input/output/exit SHA-256 receipts (Python CLI + Homebrew) | Active (`v0.1.0`) |
| [hanziva-checks-mcp](https://github.com/YHQT-code/hanziva-checks-mcp) | Local stdio MCP server for CSV join audits, manifest diffs, and story checks | Active (`v0.2.0`, Official MCP Registry) |

### Tier 2 — Independent Interactive Demos (Feature-Frozen)
Complete, standalone interactive projects retained as public works. **Active feature iteration is frozen**; maintenance is limited to blocking bug fixes, security issues, and optional one-off listing submissions.

| Repository | Role | Maintenance Policy |
| --- | --- | --- |
| [hanziva-ridge-relay](https://github.com/YHQT-code/hanziva-ridge-relay) | Multilingual daily route puzzle PWA (`v0.7.0`) | Feature-frozen; bug/security fixes only |
| [hanziva-storygraph](https://github.com/YHQT-code/hanziva-storygraph) | Branching narrative / static Twee checker & offline player (`v0.1.0` / `web-v0.4.0`) | Feature-frozen; bug/security fixes only |

### Tier 3 — Distribution & Portal Infrastructure
Maintained strictly in sync with Tier 1 releases; no independent expansion.

- [yhqt-code.github.io](https://github.com/YHQT-code/yhqt-code.github.io) — Account root landing page and canonical `sitemap.xml`
- [YHQT-code](https://github.com/YHQT-code/YHQT-code) — GitHub profile index
- [homebrew-hanziva](https://github.com/YHQT-code/homebrew-hanziva) — Homebrew tap (`bundlediff`, `fileledger`, `runreceipt`)
- [hanziva-scoop](https://github.com/YHQT-code/hanziva-scoop) — Windows Scoop bucket (`hanziva-bundlediff`)

Archived historical repositories: `hanziva-datakit-staging` (private, archived 2026-12-02 UTC).

## 2. Hard Governance Rules

1. **New-Repository Freeze**: Do not create new standalone public repositories until at least one Tier 1 project demonstrates real external adoption (independent user feedback, external issues/PRs, or package downloads beyond maintainer checks). New small utilities belong inside an existing Tier 1 repository or wait.
2. **Release & `Latest` Convention**:
   - Mark a repository's current CI-verified, ready-to-use release as a normal GitHub Release (`Latest`), even at `0.x` (the `0.x` SemVer major version already signals evolving APIs).
   - Reserve `Pre-release` strictly for genuine previews with explicit unverified gaps (e.g., `hanziva-datakit v0.5.0` public preview) or secondary sub-component tags in multi-artifact repos so `/releases/latest` always resolves predictably.
3. **CI & Security Baseline**:
   - Every code or manifest repository runs automated GitHub Actions tests on `push` to `main` and `pull_request` using SHA-pinned actions, `permissions: contents: read`, and `persist-credentials: false`.
   - Every Tier 1 repository carries `LICENSE` (MIT), `SECURITY.md` (local-only boundary + GitHub private vulnerability reporting), and `CONTRIBUTING.md` (exact test commands + synthetic-fixture rule).
   - Dependabot on paused repositories groups `minor`/`patch` updates on a monthly schedule and ignores `semver-major` bumps until active development resumes.
4. **Account vs. GitHub Organization Policy**:
   - Repositories remain under `YHQT-code` for now to avoid breaking active Go module paths, Homebrew tap references, Official MCP Registry coordinates, GitHub Actions `uses:` pins, and Search Console verification prior to external traction.
   - **Migration trigger**: Re-evaluate moving to a dedicated GitHub Organization (e.g., `hanziva-labs`) only when a Tier 1 project reaches real external adoption (e.g., 50+ stars / recurring external contributors / commercial pilot) or when launching a dedicated custom domain.
5. **Monthly Maintenance Routine (15-Minute Cap)**:
   - Run `launch-ops/snapshot.py` against the previous baseline to inspect all 14 repositories' `open_issues_count`, traffic, and release downloads.
   - Triage open external issues/PRs first; merge green grouped Dependabot minor/patch PRs; verify CI green on `main`.
