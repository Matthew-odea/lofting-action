// Captures each page with the lofting npm package and writes the report: a screenshot and a "Copy into Figma" button
// per page. On a pull request it compares the screenshots with the last successful run on the base branch.
// Settings come from action.yml as environment variables.
import { execFileSync } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const env = process.env;
const OUT = env.OUT;
const width = env.WIDTH || '1440';
const run = (cmd, args) => execFileSync(cmd, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 300000 });
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => `&${{ '&': 'amp', '<': 'lt', '>': 'gt', '"': 'quot' }[c]};`);
const output = (name, value) => env.GITHUB_OUTPUT && appendFileSync(env.GITHUB_OUTPUT, `${name}=${value}\n`);

// A page is known by its path, so a preview deploy's pages match production's.
export function page(entry, base) {
  const url = new URL(entry, base || undefined);
  const key = url.pathname + url.search;
  const slug = key.replace(/^\/+|\/+$/g, '').replace(/[^\w.-]+/g, '-') || 'home';
  return { url: url.href, key, slug };
}

// The urls input's pages, one per line (an address can hold commas: ?tags=a,b). Two pages whose names would match (/a/b
// and /a-b, /blog and /blog/, /About and /about on a Mac runner) get -2, -3 and so on, so neither overwrites the other.
export function pagesOf(urls, base) {
  const used = new Set();
  return urls.split('\n').map((s) => s.trim()).filter(Boolean).map((entry) => {
    const p = page(entry, base);
    for (let n = 2, slug = p.slug; used.has(p.slug.toLowerCase()); n++) p.slug = `${slug}-${n}`;
    used.add(p.slug.toLowerCase());
    return p;
  });
}

// Downloads the screenshots of the last successful run of this workflow on the base branch, if there is one.
function baseRun() {
  if (!env.BASE_REF) return null;
  const workflow = env.WORKFLOW_REF.split('@')[0].split('/').pop();
  try {
    const [id] = JSON.parse(run('gh', ['run', 'list', '-R', env.GITHUB_REPOSITORY, '--workflow', workflow, '--branch', env.BASE_REF,
      '--status', 'success', '--limit', '1', '--json', 'databaseId', '--jq', '[.[].databaseId]']));
    if (!id) return null;
    const dir = join(env.RUNNER_TEMP || '/tmp', 'lofting-base');
    rmSync(dir, { recursive: true, force: true });
    run('gh', ['run', 'download', String(id), '-R', env.GITHUB_REPOSITORY, '-n', env.ARTIFACT_NAME, '-D', dir]);
    return { dir, pages: JSON.parse(readFileSync(join(dir, 'pages.json'), 'utf8')) };
  } catch (err) {
    console.log(`::warning::Couldn't fetch the last run on ${env.BASE_REF} to compare with: ${err.stderr || err.message}`);
    return null;
  }
}

// ImageMagick counts the pixels that differ. GitHub's Ubuntu runners don't have it, so there any byte difference counts.
// shortcut: a page that changes on every load (a clock, an animation) always shows as changed; install ImageMagick to allow 2%.
function differs(a, b) {
  try {
    execFileSync('compare', ['-metric', 'AE', '-fuzz', '2%', a, b, 'null:'], { stdio: 'ignore' });
    return false;
  } catch (err) {
    if (err.code === 'ENOENT') return !readFileSync(a).equals(readFileSync(b));
    return true; // 1: pixels differ, 2: sizes differ
  }
}

function main() {
  const entries = pagesOf(env.URLS, env.BASE_URL);
  if (!entries.length) throw new Error('Give at least one page in the urls input.');
  rmSync(OUT, { recursive: true, force: true });
  mkdirSync(join(OUT, 'snapshots'), { recursive: true });
  const base = baseRun();
  const pages = [];
  for (const p of entries) {
    console.log(`Capturing ${p.url}`);
    try {
      const file = join(OUT, `${p.slug}.html`);
      console.log(run('npx', ['-y', `lofting@${env.LOFTING_VERSION}`, p.url, '--width', width, '--out', file]).trim());
      writeFileSync(join(OUT, 'snapshots', `${p.slug}.js`), `snapshots[${JSON.stringify(p.slug)}] = ${JSON.stringify(readFileSync(file, 'utf8'))};\n`);
      rmSync(file);
      p.png = `${p.slug}.png`;
      run('npx', ['-y', `playwright@${env.PLAYWRIGHT_VERSION}`, 'screenshot', '--channel', 'chrome', '--viewport-size', `${width},900`,
        '--full-page', '--wait-for-timeout', '1000', p.url, join(OUT, p.png)]);
      if (base) {
        const old = base.pages.find((b) => b.key === p.key && b.png);
        p.status = !old ? 'new' : differs(join(base.dir, old.png), join(OUT, p.png)) ? 'changed' : 'no change';
      }
    } catch (err) {
      p.error = String(err.stderr || err.message).trim().split('\n').pop();
      console.log(`::error::Couldn't capture ${p.url}: ${p.error}`);
    }
    pages.push(p);
  }
  writeFileSync(join(OUT, 'pages.json'), JSON.stringify(pages, null, 2));
  writeFileSync(join(OUT, 'index.html'), report(pages, base));
  if (env.BASE_REF) writeFileSync(join(OUT, 'comment.md'), comment(pages, base));
  output('changed', pages.filter((p) => p.status === 'changed').length);
  output('failed', pages.filter((p) => p.error).length);
}

const status = (p) => p.error ? `failed: ${p.error}` : p.status || '';
const where = () => env.HEAD_SHA ? ` at ${env.HEAD_SHA.slice(0, 7)}` : '';

function comment(pages, base) {
  const lines = ['<!-- lofting-action -->', `**Lofting** captured ${pages.length} page${pages.length === 1 ? '' : 's'}${where()}.`, ''];
  lines.push(base ? `Compared with the last run on \`${env.BASE_REF}\`:` : `No earlier run on \`${env.BASE_REF}\` to compare with yet.`, '');
  lines.push('| Page | Since `' + env.BASE_REF + '` |', '| --- | --- |');
  for (const p of pages) lines.push(`| ${p.url} | ${status(p) || 'not compared'} |`);
  return lines.join('\n') + '\n';
}

function report(pages, base) {
  const cards = pages.map((p) => `
<section>
  <header>
    <h2><a href="${esc(p.url)}">${esc(p.url)}</a></h2>
    ${status(p) ? `<span class="tag ${p.error ? 'failed' : esc(p.status.replace(' ', '-'))}">${esc(status(p))}</span>` : ''}
    ${p.error ? '' : `<button data-slug="${esc(p.slug)}">Copy into Figma</button>`}
  </header>
  ${p.png && !p.error ? `<div class="shot"><img src="${esc(p.png)}" alt="Screenshot of ${esc(p.url)}" loading="lazy"></div>` : ''}
</section>`).join('');
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Lofting report</title>
<style>
  body { font: 15px/1.5 system-ui, sans-serif; margin: 0 auto; max-width: 1100px; padding: 24px; color: #1a1a1a; }
  h1 { font-size: 22px; margin: 0 0 4px; }
  section { border-top: 1px solid #ddd; padding: 16px 0; }
  header { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }
  h2 { font-size: 16px; margin: 0; flex: 1; word-break: break-all; }
  button { font: inherit; padding: 6px 14px; border: 1px solid #1a1a1a; border-radius: 6px; background: #1a1a1a; color: #fff; cursor: pointer; }
  .tag { font-size: 13px; padding: 2px 8px; border-radius: 10px; background: #eee; }
  .changed { background: #fde8c8; } .new { background: #d8ecff; } .failed { background: #fbd5d5; }
  .shot { max-height: 480px; overflow: auto; border: 1px solid #ddd; margin-top: 12px; }
  .shot img { width: 100%; display: block; }
</style>
</head>
<body>
<h1>Lofting report</h1>
<p>${pages.length} page${pages.length === 1 ? '' : 's'} from ${esc(env.GITHUB_REPOSITORY || 'this run')}${esc(where())}${base ? `, compared with the last run on ${esc(env.BASE_REF)}` : ''}.
Click <b>Copy into Figma</b>, then paste into a Figma file with Cmd+V (Ctrl+V on Windows). The page arrives as editable layers.</p>
${cards}
<script>
window.snapshots = {};
const load = (slug) => new Promise((ok, fail) => {
  if (snapshots[slug]) return ok();
  const s = document.createElement('script');
  s.src = 'snapshots/' + slug + '.js';
  s.onload = ok;
  s.onerror = () => fail(new Error('Could not load the copy of this page.'));
  document.head.append(s);
});
// Figma reads the page from the clipboard as HTML. A copy event writes it unchanged, which the async clipboard API doesn't.
const put = (html) => {
  let done = false;
  const copy = (e) => { e.clipboardData.setData('text/html', html); e.preventDefault(); done = true; };
  document.addEventListener('copy', copy);
  try { document.execCommand('copy'); } finally { document.removeEventListener('copy', copy); }
  return done;
};
for (const b of document.querySelectorAll('button[data-slug]')) {
  const slug = b.dataset.slug;
  const warm = () => load(slug).catch(() => {});
  b.addEventListener('pointerenter', warm);
  b.addEventListener('focus', warm);
  b.addEventListener('click', async () => {
    try {
      b.textContent = 'Loading…';
      await load(slug);
      b.textContent = put(snapshots[slug]) ? 'Copied: paste into Figma' : 'Click again to copy';
    } catch (err) {
      b.textContent = err.message;
    }
  });
}
</script>
</body>
</html>
`;
}

if (import.meta.url === `file://${process.argv[1]}`) main();
