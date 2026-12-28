// Round-trip test for shared notes: node tools/share-test.mjs [--decrypt file key]
import { deflateRawSync } from 'node:zlib';
import { randomBytes, createCipheriv } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
const b64u = b => Buffer.from(b).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const fromB64u = s => Buffer.from(s.replace(/-/g, '+').replace(/_/g, '/'), 'base64');

async function openBlob(keyBytes, blob) {               // same code as n.html
  const key = await crypto.subtle.importKey('raw', keyBytes, 'AES-GCM', false, ['decrypt']);
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: blob.slice(0, 12) }, key, blob.slice(12));
  const stream = new Blob([plain]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return JSON.parse(await new Response(stream).text());
}

if (process.argv[2] === '--decrypt') {
  const n = await openBlob(fromB64u(process.argv[4]), new Uint8Array(readFileSync(process.argv[3])));
  console.log(JSON.stringify(n, null, 1).slice(0, 600));
} else {
  const payload = { v: 1, kind: 'meeting', title: 'Jarvis launch plan', start: 1798400000, seconds: 1740, where: 'Zoom',
    summary: 'We picked the launch plan for the iPhone app.', takeaways: ['Keyboard must work in every app'], decisions: ['Summaries stay on device'],
    actions: [{ text: 'Send the TestFlight link', owner: 'Parker' }], speakers: [{ id: 'S1', name: 'Parker' }],
    segments: [{ t: 3, who: 'S1', text: 'Okay, let’s get started.' }], text: '', from: '' };
  const data = deflateRawSync(Buffer.from(JSON.stringify(payload)));
  const key = randomBytes(32), iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', key, iv);
  const blob = Buffer.concat([iv, c.update(data), c.final(), c.getAuthTag()]);
  writeFileSync('/tmp/sample.bin', blob); writeFileSync('/tmp/sample.key', b64u(key));
  console.log('inline link: https://jarvis-ai-psi-inky.vercel.app/n/#' + b64u(key) + '.' + b64u(blob));
  const back = await openBlob(key, new Uint8Array(blob));
  console.log('round trip:', back.title === payload.title && back.actions[0].owner === 'Parker' ? 'OK' : 'FAIL');
}
