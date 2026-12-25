// node test.mjs: checks how page addresses become keys and file names.
import assert from 'node:assert/strict';
import { page, pagesOf } from './capture.mjs';

assert.deepEqual(page('/', 'https://example.com'), { url: 'https://example.com/', key: '/', slug: 'home' });
assert.deepEqual(page('/blog/a post/?x=1', 'https://preview.example.com/'), { url: 'https://preview.example.com/blog/a%20post/?x=1', key: '/blog/a%20post/?x=1', slug: 'blog-a-20post-x-1' });
assert.equal(page('https://example.com/privacy/', 'https://other.com').url, 'https://example.com/privacy/');
assert.equal(page('https://example.com/privacy/', '').key, '/privacy/');
assert.throws(() => page('/no-base', ''));
// One page a line, commas and all; names that would match get a number.
const listed = pagesOf(' /\n/tags/?t=a,b\n\n/a/b\n/a-b\n/blog\n/blog/\n/About\n/about\n/home\n', 'https://example.com');
assert.deepEqual(listed.map((p) => p.key), ['/', '/tags/?t=a,b', '/a/b', '/a-b', '/blog', '/blog/', '/About', '/about', '/home']);
assert.deepEqual(listed.map((p) => p.slug), ['home', 'tags-t-a-b', 'a-b', 'a-b-2', 'blog', 'blog-2', 'About', 'about-2', 'home-2']);
console.log('ok');
