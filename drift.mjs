// The drift report: where a captured page disagrees with a design library. It lists the colours, text styles (font,
// size and weight) and UI components the page uses that the library doesn't have. The page's side comes from the copy
// lofting already saved (Figma's own capture format, which records each element's styles and component name); the
// library's from Figma's REST API or a tokens file.

// A CSS colour as [r, g, b, a], r, g and b 0-255; null for one it can't read. Covers what Chrome's computed styles give
// (rgb, lab, lch, oklab, oklch, color(srgb)) and what tokens files hold (hex, rgb, hsl).
// shortcut: no named colours or display-p3; add them if a library or page needs them.
export function parseColor(input) {
  const s = String(input).trim().toLowerCase();
  const h = s.match(/^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/)?.[1];
  if (h) {
    const d = h.length <= 4 ? [...h].map((c) => c + c) : h.match(/../g);
    const [r, g, b, a = 255] = d.map((x) => parseInt(x, 16));
    return [r, g, b, a / 255];
  }
  const m = s.match(/^(rgba?|hsla?|lab|lch|oklab|oklch|color)\((.*)\)$/);
  if (!m) return null;
  let [fn, body] = [m[1], m[2]];
  let space;
  if (fn === 'color') [space, body] = body.split(/\s+(.*)/s);
  const parts = body.split(/[\s,/]+/).filter(Boolean);
  const num = (v, scale = 1) => (v === 'none' ? 0 : v?.endsWith('%') ? (parseFloat(v) / 100) * scale : parseFloat(v));
  const alpha = parts[3] === undefined ? 1 : num(parts[3]);
  let rgb;
  if (fn.startsWith('rgb')) rgb = parts.slice(0, 3).map((v) => num(v, 255));
  else if (fn === 'color' && space === 'srgb') rgb = parts.slice(0, 3).map((v) => num(v) * 255);
  else if (fn.startsWith('hsl')) {
    const [hue, sat, light] = [num(parts[0]), num(parts[1]), num(parts[2])];
    const [S, L] = [sat > 1 ? sat / 100 : sat, light > 1 ? light / 100 : light];
    const f = (n) => {
      const k = (n + hue / 30) % 12;
      return (L - S * Math.min(L, 1 - L) * Math.max(-1, Math.min(k - 3, 9 - k, 1))) * 255;
    };
    rgb = [f(0), f(8), f(4)];
  } else if (fn === 'lab' || fn === 'lch') {
    let [L, a, b] = [num(parts[0], 100), num(parts[1], 125), num(parts[2], 125)];
    if (fn === 'lch') [a, b] = [a * Math.cos((num(parts[2]) * Math.PI) / 180), a * Math.sin((num(parts[2]) * Math.PI) / 180)];
    rgb = labToRgb(L, a, b);
  } else if (fn === 'oklab' || fn === 'oklch') {
    let [L, a, b] = [num(parts[0]), num(parts[1], 0.4), num(parts[2], 0.4)];
    if (fn === 'oklch') [a, b] = [a * Math.cos((num(parts[2]) * Math.PI) / 180), a * Math.sin((num(parts[2]) * Math.PI) / 180)];
    rgb = oklabToRgb(L, a, b);
  } else return null;
  if ([...rgb, alpha].some(Number.isNaN)) return null;
  return [...rgb.map((v) => Math.min(255, Math.max(0, v))), Math.min(1, Math.max(0, alpha))];
}

// CSS Color 4's conversions: CIE Lab (D50) and OKLab, to sRGB.
const gamma = (v) => 255 * (Math.abs(v) <= 0.0031308 ? 12.92 * v : Math.sign(v) * (1.055 * Math.abs(v) ** (1 / 2.4) - 0.055));
const times = (m, v) => m.map((row) => row[0] * v[0] + row[1] * v[1] + row[2] * v[2]);
const XYZ_TO_SRGB = [[3.2409699419045226, -1.537383177570094, -0.4986107602930034], [-0.9692436362808796, 1.8759675015077202, 0.04155505740717559], [0.05563007969699366, -0.20397695888897652, 1.0569715142428786]];
const D50_TO_D65 = [[0.9554734527042182, -0.023098536874261423, 0.0632593086610217], [-0.028369706963208136, 1.0099954580058226, 0.021041398966943008], [0.012314001688319899, -0.020507696433477912, 1.3303659366080753]];
function labToRgb(L, a, b) {
  const [e, k] = [216 / 24389, 24389 / 27];
  const fy = (L + 16) / 116;
  const [fx, fz] = [fy + a / 500, fy - b / 200];
  const xyz = [fx ** 3 > e ? fx ** 3 : (116 * fx - 16) / k, L > k * e ? fy ** 3 : L / k, fz ** 3 > e ? fz ** 3 : (116 * fz - 16) / k];
  return times(XYZ_TO_SRGB, times(D50_TO_D65, [xyz[0] * 0.3457 / 0.3585, xyz[1], xyz[2] * (1 - 0.3457 - 0.3585) / 0.3585])).map(gamma);
}
function oklabToRgb(L, a, b) {
  const [l, m, s] = [L + 0.3963377774 * a + 0.2158037573 * b, L - 0.1055613458 * a - 0.0638541728 * b, L - 0.0894841775 * a - 1.291485548 * b].map((v) => v ** 3);
  return times([[4.0767416621, -3.3077115913, 0.2309699292], [-1.2684380046, 2.6097574011, -0.3413193965], [-0.0041960863, -0.7034186147, 1.707614701]], [l, m, s]).map(gamma);
}

export const hex = ([r, g, b, a]) => '#' + [r, g, b, ...(a < 1 ? [a * 255] : [])].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');

// Names compare without case, spaces or punctuation, and a Figma name's folders ("Forms/Text Field") are left off.
export const componentKey = (name) => String(name).split('/').pop().toLowerCase().replace(/[^a-z0-9]/g, '');
const WEIGHTS = { thin: 100, hairline: 100, extralight: 200, ultralight: 200, light: 300, regular: 400, normal: 400, book: 400, medium: 500, semibold: 600, demibold: 600, bold: 700, extrabold: 800, ultrabold: 800, black: 900, heavy: 900 };
// A text style as { family, size (px), weight }, from Figma's or a tokens file's values; null if its size isn't a number.
export function font(family, size, weight = 400) {
  const name = (Array.isArray(family) ? family[0] : String(family).split(',')[0]).trim().replace(/^["']|["']$/g, '');
  const raw = typeof size === 'object' && size ? size.value : size; // DTCG's { value: 14, unit: 'px' }
  const px = parseFloat(raw) * (/rem$/.test(String(raw)) ? 16 : 1);
  const w = Number(weight) || WEIGHTS[String(weight).toLowerCase().replace(/[^a-z]/g, '')] || 400;
  return name && Number.isFinite(px) ? { family: name, size: px, weight: w } : null;
}
const fontLabel = (f) => `${f.family} ${+f.size.toFixed(2)}px ${f.weight}`;

// What a page uses, from the copy lofting saved: each colour, text style and component, with how often and an example
// of its text. The copy leaves out a style that matches a plain <div>'s, so a missing size is 16px and colour black.
export function used(html) {
  const data = html.match(/\(figh2d\)(.*?)\(\/figh2d\)/s)?.[1];
  if (!data) throw new Error("the saved copy has no page snapshot in it.");
  const doc = JSON.parse(Buffer.from(data, 'base64').toString('utf8'));
  const colors = new Map(), fonts = new Map(), components = new Map();
  const add = (map, key, item, example) => {
    if (!map.has(key)) map.set(key, { ...item, count: 0, example });
    const e = map.get(key);
    e.count++;
    e.example ||= example;
    return e;
  };
  const textOf = (n) => (n.nodeType === 3 ? n.text.trim() : (n.childNodes || []).map(textOf).find(Boolean) || '');
  const walk = (n) => {
    const s = n.styles || {};
    if (n.nodeType !== 1 || s.visibility === 'hidden' || s.opacity === '0') return;
    const example = textOf(n).replace(/\s+/g, ' ').slice(0, 40);
    const colour = (value, kind) => {
      const c = parseColor(value);
      if (!c || !c[3]) return;
      const e = add(colors, hex(c), { hex: hex(c), rgba: c, kinds: [] }, example);
      if (!e.kinds.includes(kind)) e.kinds.push(kind);
    };
    if (n.childNodes.some((c) => c.nodeType === 3 && c.text.trim())) {
      colour(s.color || 'rgb(0, 0, 0)', 'text');
      const f = s.fontFamily ? font(s.fontFamily, s.fontSize || '16px', s.fontWeight || 400) : { family: "the browser's default font", size: parseFloat(s.fontSize || 16), weight: +(s.fontWeight || 400) };
      if (f) add(fonts, fontLabel(f), f, example);
    }
    if (s.backgroundColor) colour(s.backgroundColor, 'background');
    for (const side of ['Top', 'Right', 'Bottom', 'Left']) {
      if (parseFloat(s[`border${side}Width`]) > 0 && !/none|hidden/.test(s[`border${side}Style`] || 'none')) colour(s[`border${side}Color`] || 'rgb(0, 0, 0)', 'border');
    }
    // lofting names a layer after the UI-library component it is ("Button / outlined / small"); icons and ::before
    // boxes are named too, but aren't components.
    const name = n.owningReactComponent?.split(' / ')[0];
    if (name && !/^(Icon|::)/.test(name)) add(components, name, { name }, example);
    n.childNodes.forEach(walk);
  };
  walk(doc.root);
  return { colors: [...colors.values()], fonts: [...fonts.values()], components: [...components.values()] };
}

// What the page uses that the library hasn't got, most used first. A kind the library has none of isn't checked (null).
// Colours match within 2 of 255 on each channel, as converting between colour spaces rounds. A component whose name
// starts with a library component's counts as part of it (CardHeader of Card), as UI libraries name their parts so.
export function compare(page, library) {
  const near = (a, b) => Math.max(...[0, 1, 2].map((i) => Math.abs(a[i] - b[i]))) <= 2 && Math.abs(a[3] - b[3]) <= 0.02;
  const sameFont = (a, b) => a.family.toLowerCase() === b.family.toLowerCase() && Math.abs(a.size - b.size) < 0.05 && a.weight === b.weight;
  const keys = [...new Set(library.components.map(componentKey))];
  const missing = (list, has, check) => (has ? list.filter((x) => !check(x)).sort((a, b) => b.count - a.count) : null);
  return {
    colors: missing(page.colors, library.colors.length, (c) => library.colors.some((l) => near(c.rgba, l))),
    fonts: missing(page.fonts, library.fonts.length, (f) => library.fonts.some((l) => sameFont(f, l))),
    components: missing(page.components, keys.length, (c) => keys.some((k) => componentKey(c.name).startsWith(k))),
  };
}

// A tokens file: any JSON. Every string that reads as a colour counts as one; every object with a font family and size
// (fontFamily and fontSize, or family and size, with an optional weight) as a text style; and the strings in a
// "components" list as component names. That reads a plain file and W3C design-tokens or Tokens Studio exports alike.
export function fromTokens(json) {
  const library = { colors: [], fonts: [], components: [], notes: [] };
  const walk = (v, key) => {
    if (typeof v === 'string') {
      const c = parseColor(v);
      if (c) library.colors.push(c);
    } else if (Array.isArray(v)) {
      if (key === 'components') library.components.push(...v.filter((n) => typeof n === 'string'));
      else v.forEach((x) => walk(x));
    } else if (v && typeof v === 'object') {
      const family = v.fontFamily ?? v.family;
      const size = v.fontSize ?? v.size;
      if (family && size != null) {
        const f = font(family, size, v.fontWeight ?? v.weight);
        if (f) library.fonts.push(f);
      } else for (const [k, x] of Object.entries(v)) walk(x, k);
    }
  };
  walk(json);
  return library;
}

// A Figma library, from its file's link or key: its published colour and text styles (GET /v1/files/:key/styles, then
// the style nodes' fills and type from /nodes), its published components (/components, a variant by its set's name),
// and its colour variables (/variables/local, which Figma opens to Enterprise plans only). What it can't read becomes a
// note and the rest goes on.
export async function fromFigma(file, token, fetch = globalThis.fetch) {
  const key = String(file).match(/figma\.com\/(?:file|design)\/([\w-]+)/)?.[1] || String(file).trim();
  const library = { colors: [], fonts: [], components: [], notes: [] };
  const get = async (path) => {
    const res = await fetch(`https://api.figma.com/v1/files/${key}${path}`, { headers: { 'X-Figma-Token': token } });
    const body = await res.json().catch(() => ({}));
    const why = String(body.message || body.err || '').replace(/\.+$/, '');
    if (!res.ok) throw new Error(`Figma answered ${res.status}${why ? `: ${why}` : ''}`);
    return body;
  };
  const paint = (p) => p.type === 'SOLID' && p.visible !== false && library.colors.push([p.color.r * 255, p.color.g * 255, p.color.b * 255, (p.color.a ?? 1) * (p.opacity ?? 1)]);
  try {
    const ids = (await get('/styles')).meta.styles.filter((s) => s.style_type === 'FILL' || s.style_type === 'TEXT').map((s) => s.node_id);
    for (let i = 0; i < ids.length; i += 100) {
      const { nodes } = await get(`/nodes?ids=${encodeURIComponent(ids.slice(i, i + 100).join(','))}&depth=1`);
      for (const n of Object.values(nodes)) {
        const doc = n?.document;
        if (!doc) continue;
        if (doc.type === 'TEXT' && doc.style) {
          const f = font(doc.style.fontFamily, doc.style.fontSize, doc.style.fontWeight);
          if (f) library.fonts.push(f);
        } else (doc.fills || []).forEach(paint);
      }
    }
  } catch (err) {
    library.notes.push(`Couldn't read the library's styles: ${err.message}.`);
  }
  try {
    library.components = (await get('/components')).meta.components.map((c) => c.containing_frame?.containingComponentSet?.name || c.name);
  } catch (err) {
    library.notes.push(`Couldn't read the library's components: ${err.message}.`);
  }
  try {
    for (const v of Object.values((await get('/variables/local')).meta.variables)) {
      if (v.resolvedType !== 'COLOR') continue;
      for (const c of Object.values(v.valuesByMode)) if (c.type !== 'VARIABLE_ALIAS') library.colors.push([c.r * 255, c.g * 255, c.b * 255, c.a ?? 1]);
    }
  } catch (err) {
    // Most plans can't read variables, so it's only worth saying when the styles gave no colours either.
    if (!library.colors.length) library.notes.push(`Couldn't read the library's colour variables, which Figma's API gives to Enterprise plans only: ${err.message}.`);
  }
  return library;
}

// One line saying what a page's drift is: "3 colours, 1 text style".
export function summary(drift) {
  const parts = [['colours', 'colour', drift.colors], ['text styles', 'text style', drift.fonts], ['components', 'component', drift.components]]
    .filter(([, , list]) => list?.length).map(([many, one, list]) => `${list.length} ${list.length === 1 ? one : many}`);
  return parts.length ? parts.join(', ') : 'none';
}

// Each kind's list, as [heading, [line, ...]], for the report and the comment.
export function details(drift) {
  const where = (x) => `${x.count} place${x.count === 1 ? '' : 's'}${x.example ? `, e.g. “${x.example}”` : ''}`;
  return [
    ['Colours not in the library', drift.colors?.map((c) => `${c.hex} (${c.kinds.join(', ')}; ${where(c)})`)],
    ['Text styles not in the library', drift.fonts?.map((f) => `${fontLabel(f)} (${where(f)})`)],
    ['Components not in the library', drift.components?.map((c) => `${c.name} (${where(c)})`)],
  ].filter(([, lines]) => lines?.length);
}
