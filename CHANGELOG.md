# Changelog
All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## Unreleased

## 1.1.1 - 2026-12-29
### Changed
- Captures with lofting 0.1.11 by default.

## 1.1.0 - 2026-12-28
### Added
- Drift report: with `figma-file` and `figma-token`, or a `tokens` file, the report and comment list each page's colours, text styles and components that the library hasn't got.
- A `drift` output counting them.

### Changed
- Captures with lofting 0.1.9 by default.

## 1.0.1 - 2026-12-25
### Changed
- Captures with lofting 0.1.7 by default.

### Fixed
- A pull request from a fork no longer fails the job: the comment, which its read-only token can't write, is skipped with a notice.
- `urls` is split on new lines only, so an address with commas (`?tags=a,b`) stays whole.
- Pages whose file names would match (`/a/b` and `/a-b`, `/blog` and `/blog/`) no longer overwrite each other in the report.

## 1.0.0 - 2026-12-19
### Added
- Captures each page with the `lofting` npm package and makes a report with a screenshot and a Copy into Figma button per page.
- On a pull request, comments with the pages and which of them look different since the base branch's last run.
- Can deploy the report to GitHub Pages with `pages: true`.
- Captures with `lofting` 0.1.6, with its anonymous usage count turned off.
