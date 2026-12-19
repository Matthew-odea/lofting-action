// node test.mjs: checks how page addresses become keys and file names.
import assert from 'node:assert/strict';
import { page } from './capture.mjs';

assert.deepEqual(page('/', 'https://example.com'), { url: 'https://example.com/', key: '/', slug: 'home' });
assert.deepEqual(page('/blog/a post/?x=1', 'https://preview.example.com/'), { url: 'https://preview.example.com/blog/a%20post/?x=1', key: '/blog/a%20post/?x=1', slug: 'blog-a-20post-x-1' });
assert.equal(page('https://example.com/privacy/', 'https://other.com').url, 'https://example.com/privacy/');
assert.equal(page('https://example.com/privacy/', '').key, '/privacy/');
assert.throws(() => page('/no-base', ''));
console.log('ok');
