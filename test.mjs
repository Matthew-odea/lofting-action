// node test.mjs: checks how page addresses become keys and file names, and the drift report's comparison.
import assert from 'node:assert/strict';
import { page, pagesOf } from './capture.mjs';
import { compare, details, fromFigma, fromTokens, hex, parseColor, summary, used } from './drift.mjs';

assert.deepEqual(page('/', 'https://example.com'), { url: 'https://example.com/', key: '/', slug: 'home' });
assert.deepEqual(page('/blog/a post/?x=1', 'https://preview.example.com/'), { url: 'https://preview.example.com/blog/a%20post/?x=1', key: '/blog/a%20post/?x=1', slug: 'blog-a-20post-x-1' });
assert.equal(page('https://example.com/privacy/', 'https://other.com').url, 'https://example.com/privacy/');
assert.equal(page('https://example.com/privacy/', '').key, '/privacy/');
assert.throws(() => page('/no-base', ''));
// One page a line, commas and all; names that would match get a number.
const listed = pagesOf(' /\n/tags/?t=a,b\n\n/a/b\n/a-b\n/blog\n/blog/\n/About\n/about\n/home\n', 'https://example.com');
assert.deepEqual(listed.map((p) => p.key), ['/', '/tags/?t=a,b', '/a/b', '/a-b', '/blog', '/blog/', '/About', '/about', '/home']);
assert.deepEqual(listed.map((p) => p.slug), ['home', 'tags-t-a-b', 'a-b', 'a-b-2', 'blog', 'blog-2', 'About', 'about-2', 'home-2']);

// Colours as Chrome's computed styles and tokens files give them.
const hexOf = (s) => parseColor(s) && hex(parseColor(s));
assert.equal(hexOf('rgb(26, 26, 26)'), '#1a1a1a');
assert.equal(hexOf('rgba(0, 0, 0, 0.5)'), '#00000080');
assert.equal(hexOf('lab(100 0 0)'), '#ffffff');
assert.equal(hexOf('lab(48.496 0 0)'), '#737373');
assert.equal(hexOf('oklch(0.623 0.214 259.815)'), '#2b7fff'); // Tailwind 4's blue-500
assert.equal(hexOf('oklab(0 0 0 / 0.7)'), '#000000b3');
assert.equal(hexOf('color(srgb 1 0 0)'), '#ff0000');
assert.equal(hexOf('#ABC'), '#aabbcc');
assert.equal(hexOf('hsl(0 100% 50%)'), '#ff0000');
assert.equal(hexOf('Inter'), null);

// A page's copy as lofting saves it: Figma's capture format, base64 in the HTML. Styles that match a plain <div>'s are
// left out, so the first paragraph's text is black at 16px.
const el = (styles, childNodes = [], extra = {}) => ({ nodeType: 1, tag: 'DIV', attributes: {}, styles, rect: {}, childNodes, ...extra });
const text = (t) => ({ nodeType: 3, text: t, rect: {} });
const snapshot = (root) => `<meta charset="utf-8"><span data-h2d="<!--(figh2d)${Buffer.from(JSON.stringify({ root, version: 2 })).toString('base64')}(/figh2d)-->"></span>`;
const html = snapshot(el({ backgroundColor: 'rgb(255, 255, 255)', fontFamily: 'Inter, sans-serif' }, [
  el({ fontFamily: 'Inter, sans-serif' }, [text('Plain text')]),
  el({ fontFamily: '"Inter"', fontSize: '14px', fontWeight: '600', color: 'oklch(0.623 0.214 259.815)', backgroundColor: 'rgb(18, 52, 86)', borderTopWidth: '1px', borderTopStyle: 'solid', borderTopColor: 'rgb(200, 200, 200)', borderBottomColor: 'rgb(1, 2, 3)', borderBottomStyle: 'solid' }, [text('Sign in')], { owningReactComponent: 'Button / contained / sizeSmall' }),
  el({ fontFamily: 'Inter', color: 'rgb(255, 0, 0)', visibility: 'hidden' }, [text('Hidden')]),
  el({}, [], { owningReactComponent: 'Icon / search' }),
  el({ fontFamily: 'Inter', fontSize: '14px', fontWeight: '600', color: 'rgb(0, 0, 0)' }, [text('Chip')], { owningReactComponent: 'Chip / filled' }),
]));
const page1 = used(html);
assert.deepEqual(page1.colors.map((c) => [c.hex, c.kinds.join(), c.count]), [['#ffffff', 'background', 1], ['#000000', 'text', 2], ['#2b7fff', 'text', 1], ['#123456', 'background', 1], ['#c8c8c8', 'border', 1]]);
assert.deepEqual(page1.fonts.map((f) => [f.family, f.size, f.weight, f.count, f.example]), [['Inter', 16, 400, 1, 'Plain text'], ['Inter', 14, 600, 2, 'Sign in']]);
assert.deepEqual(page1.components.map((c) => c.name), ['Button', 'Chip']);
assert.throws(() => used('<p>no snapshot</p>'), /no page snapshot/);

// A tokens file: a plain one, and a W3C design-tokens one, read the same way.
const plain = fromTokens({ colors: { white: '#fff', ink: '#000', blue: '#2b80ff' }, fonts: [{ family: 'Inter', size: 16 }], components: ['Forms/Button'] });
assert.equal(plain.colors.length, 3);
assert.deepEqual(plain.fonts, [{ family: 'Inter', size: 16, weight: 400 }]);
const dtcg = fromTokens({ color: { brand: { $type: 'color', $value: '#123456' } }, type: { label: { $type: 'typography', $value: { fontFamily: ['Inter', 'sans-serif'], fontSize: '0.875rem', fontWeight: 'SemiBold' } } } });
assert.deepEqual(dtcg.colors.map(hex), ['#123456']);
assert.deepEqual(dtcg.fonts, [{ family: 'Inter', size: 14, weight: 600 }]);

// What's left over: #2b7fff is within rounding of the library's #2b80ff, and Forms/Button is Button. The tokens file
// above has no components, so those aren't checked.
const drift = compare(page1, plain);
assert.deepEqual(drift.colors.map((c) => c.hex), ['#123456', '#c8c8c8']);
assert.deepEqual(drift.fonts.map((f) => f.size), [14]);
assert.deepEqual(drift.components.map((c) => c.name), ['Chip']);
assert.equal(compare(page1, dtcg).components, null);
// A UI library's part (CardHeader) counts as its component (Card).
assert.deepEqual(compare({ colors: [], fonts: [], components: [{ name: 'CardHeader', count: 1 }, { name: 'Table', count: 1 }] }, { colors: [], fonts: [], components: ['Components/Card'] }).components.map((c) => c.name), ['Table']);
assert.equal(summary(drift), '2 colours, 1 text style, 1 component');
assert.equal(summary({ colors: [], fonts: null, components: [] }), 'none');
assert.deepEqual(details(drift).map(([heading, lines]) => [heading, lines[0]]), [
  ['Colours not in the library', '#123456 (background; 1 place, e.g. “Sign in”)'],
  ['Text styles not in the library', 'Inter 14px 600 (2 places, e.g. “Sign in”)'],
  ['Components not in the library', 'Chip (1 place, e.g. “Chip”)'],
]);

// A Figma library, from answers shaped like Figma's REST API's (developers.figma.com/docs/rest-api): published styles,
// their nodes' fills and type, components (a variant by its set's name), and variables refused, as on plans below
// Enterprise, said only when the styles gave no colours.
const answers = {
  '/styles': { meta: { styles: [{ node_id: '1:1', style_type: 'FILL' }, { node_id: '1:2', style_type: 'TEXT' }, { node_id: '1:3', style_type: 'EFFECT' }] } },
  '/nodes?ids=1%3A1%2C1%3A2&depth=1': { nodes: {
    '1:1': { document: { type: 'RECTANGLE', fills: [{ type: 'SOLID', color: { r: 18 / 255, g: 52 / 255, b: 86 / 255, a: 1 } }, { type: 'SOLID', visible: false, color: { r: 1, g: 0, b: 0, a: 1 } }] } },
    '1:2': { document: { type: 'TEXT', style: { fontFamily: 'Inter', fontWeight: 600, fontSize: 14 } } },
  } },
  '/components': { meta: { components: [{ name: 'Size=Small, Variant=Filled', containing_frame: { containingComponentSet: { name: 'Chip' } } }, { name: 'Avatar', containing_frame: {} }] } },
};
const calls = [];
const fakeFetch = async (url, { headers }) => {
  const path = url.replace('https://api.figma.com/v1/files/AbC123', '');
  calls.push([path, headers['X-Figma-Token']]);
  const body = answers[path] || { status: 403, error: true, message: 'Limited by Figma plan' };
  return { ok: !!answers[path], status: answers[path] ? 200 : 403, json: async () => body };
};
const figma = await fromFigma('https://www.figma.com/design/AbC123/Library?node-id=0-1', 'secret', fakeFetch);
assert.deepEqual(calls.map(([p]) => p), ['/styles', '/nodes?ids=1%3A1%2C1%3A2&depth=1', '/components', '/variables/local']);
assert.ok(calls.every(([, token]) => token === 'secret'));
assert.deepEqual(figma.colors.map(hex), ['#123456']);
assert.deepEqual(figma.fonts, [{ family: 'Inter', size: 14, weight: 600 }]);
assert.deepEqual(figma.components, ['Chip', 'Avatar']);
assert.deepEqual(figma.notes, []); // variables refused, but the styles gave colours
answers['/styles'] = { meta: { styles: [] } };
assert.deepEqual((await fromFigma('AbC123', 'secret', fakeFetch)).notes, ["Couldn't read the library's colour variables, which Figma's API gives to Enterprise plans only: Figma answered 403: Limited by Figma plan."]);
answers['/styles'] = { meta: { styles: [{ node_id: '1:1', style_type: 'FILL' }, { node_id: '1:2', style_type: 'TEXT' }] } };
const fromFile = compare(page1, figma);
assert.deepEqual(fromFile.components.map((c) => c.name), ['Button']);
assert.deepEqual(fromFile.fonts.map((f) => f.size), [16]);
// Variables, when Figma gives them: aliases are left out, as the variable they point to is listed itself.
answers['/variables/local'] = { meta: { variables: { a: { resolvedType: 'COLOR', valuesByMode: { light: { r: 1, g: 1, b: 1, a: 1 }, dark: { type: 'VARIABLE_ALIAS', id: 'VariableID:1:3' } } }, b: { resolvedType: 'FLOAT', valuesByMode: { m: 4 } } } } };
assert.deepEqual((await fromFigma('AbC123', 'secret', fakeFetch)).colors.map(hex), ['#123456', '#ffffff']);
console.log('ok');
