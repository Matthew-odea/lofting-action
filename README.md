# Lofting: copy pages into Figma

A GitHub Action that captures your app's pages on every push, deploy or pull request, and makes a report with a
screenshot of each page and a **Copy into Figma** button. Click it, paste into Figma, and the page arrives as editable
layers: frames, text you can edit, pictures and icons.

On a pull request it also comments with the pages, which of them look different since the last run on your base
branch, and a link to the report.

![A Lofting report: each page's screenshot with a Copy into Figma button](report.png)

It uses [Lofting](https://lofting.dev)'s command line (the `lofting` npm package) in the runner's Chrome. Free and
MIT licensed.

## Why a report, not a Figma file

Figma's REST API can read files but can't add layers to one, so no Action can write into your Figma file by itself.
Pasting can, and the report puts each page one click from your clipboard.

## Usage

```yaml
name: Lofting
on:
  push:
    branches: [main]
  pull_request:

permissions:
  contents: read
  actions: read         # to find main's last run, for the comparison
  pull-requests: write  # to comment on pull requests

jobs:
  lofting:
    runs-on: ubuntu-latest
    steps:
      - uses: Matthew-odea/lofting-action@v1
        with:
          base-url: https://example.com
          urls: |
            /
            /pricing/
            /sign-in/
```

The comparison on a pull request is with the last successful run of the same workflow on the base branch, so run it on
pushes to that branch too. Point `base-url` at your preview deploy on pull requests (see
[examples/lofting.yml](examples/lofting.yml)). After a deploy, use the deploy's address:

```yaml
on: deployment_status
jobs:
  lofting:
    if: github.event.deployment_status.state == 'success'
    runs-on: ubuntu-latest
    steps:
      - uses: Matthew-odea/lofting-action@v1
        with:
          base-url: ${{ github.event.deployment_status.target_url }}
          urls: /
```

## Inputs

| Input | Default | |
| --- | --- | --- |
| `urls` | | The pages, one per line (not separated by commas): full addresses, or paths joined to `base-url` |
| `base-url` | | The address paths are joined to |
| `width` | `1440` | The browser window's width in pixels |
| `comment` | `true` | Comment on pull requests. Skipped, with a notice, on pull requests from forks, whose token can't comment |
| `pages` | `false` | Also deploy the report to GitHub Pages (not from pull requests). Needs `pages: write` and `id-token: write`, and Pages set to deploy from GitHub Actions |
| `artifact-name` | `lofting-report` | The name the report is uploaded as |
| `lofting-version` | `0.1.11` | The `lofting` npm package's version |
| `figma-file` | | A Figma library's link or key, to compare each page with (see [Drift report](#drift-report)). Needs `figma-token` |
| `figma-token` | | A Figma personal access token that can read `figma-file`, from a secret |
| `tokens` | | A JSON file in your repository of colours, text styles and component names to compare each page with. Needs `actions/checkout` first |
| `github-token` | `github.token` | Reads the base branch's runs and writes the comment |

Outputs: `report-dir`, `artifact-url`, `pages-url`, `changed` (how many pages look different) and `drift` (how many
colours, text styles and components the pages use that the library hasn't got, counted page by page).

## Drift report

Give the Action your design library and the report and pull request comment list, for each page, the colours, text
styles (font, size and weight) and UI components it uses that the library hasn't got:

```yaml
      - uses: Matthew-odea/lofting-action@v1
        with:
          base-url: https://example.com
          urls: /
          figma-file: https://www.figma.com/design/AbC123/Design-system
          figma-token: ${{ secrets.FIGMA_TOKEN }}
```

- **From Figma:** the library file's published colour and text styles and published components. Make the token in
  Figma under Settings, Security, Personal access tokens, with the `library_content:read` and `file_content:read`
  scopes, and save it as a repository secret. On Figma's Enterprise plan, add `file_variables:read` and the library's
  colour variables count too; Figma's API doesn't give variables to other plans.
- **From a file:** set `tokens` to a JSON file in your repository (check it out first with `actions/checkout`). Every
  colour in it counts (`#1a73e8`, `rgb()`, `hsl()`), every object with a font family and size is a text style, and a
  `components` list names the components. A plain file like this works, and so do W3C design-tokens and Tokens Studio
  exports:

  ```json
  {
    "colors": { "primary": "#1a73e8", "text": "#1a1a1a", "surface": "#ffffff" },
    "fonts": [{ "family": "Inter", "size": 16, "weight": 400 }, { "family": "Inter", "size": 24, "weight": 600 }],
    "components": ["Button", "Card", "TextField"]
  }
  ```

Colours match within rounding. Components are the UI-library components Lofting recognises on the page (MUI, Mantine,
Ant Design, Bootstrap, Chakra and shadcn/ui), matched by name without case or spaces; a part such as `CardHeader` counts
as `Card`. A kind the library has none of isn't checked. The comparison reads the copy Lofting already made of each
page, so it adds no time to the run beyond reading the library.

## The report

Download the `lofting-report` artifact from the run, unzip it and open `index.html`, or open it on GitHub Pages with
`pages: true`. Click **Copy into Figma** (tested in Chrome), then paste into
Figma with Cmd+V (Ctrl+V on Windows).

Pages behind a login can't be captured here. For those, use the [Lofting browser extension](https://lofting.dev).
