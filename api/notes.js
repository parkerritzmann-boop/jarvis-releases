// Shared notes: stores and serves encrypted note blobs. The server never sees the key (it lives in the link's #fragment),
// so everything stored here is ciphertext. See n.html for the viewer.
import { put, get } from '@vercel/blob';
import { randomBytes } from 'node:crypto';

const MAX = 2 * 1024 * 1024;
const ID = /^[A-Za-z0-9]{10}$/;
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

function json(obj, status = 200) {
  return new Response(JSON.stringify(obj), { status, headers: { 'Content-Type': 'application/json', ...cors } });
}

function newId() {
  const bytes = randomBytes(10);
  let s = '';
  for (const b of bytes) s += ALPHABET[b % ALPHABET.length];
  return s;
}

export function OPTIONS() {
  return new Response(null, { status: 204, headers: cors });
}

export async function POST(request) {
  const declared = Number(request.headers.get('content-length') || 0);
  if (declared > MAX) return json({ error: 'Too large' }, 413);
  const body = Buffer.from(await request.arrayBuffer());   // @vercel/blob's put takes a Buffer, not a bare Uint8Array
  if (body.length < 29) return json({ error: 'Empty' }, 400);          // nonce 12 + tag 16 + at least 1 byte
  if (body.length > MAX) return json({ error: 'Too large' }, 413);
  for (let i = 0; i < 3; i++) {
    const id = newId();
    try {
      await put(`notes/${id}`, body, {
        access: 'private',
        addRandomSuffix: false,
        allowOverwrite: false,
        contentType: 'application/octet-stream',
      });
      return json({ id });
    } catch (e) {
      if (i === 2) return json({ error: 'Could not save' }, 500);
    }
  }
}

export async function GET(request) {
  const id = new URL(request.url).searchParams.get('id') || '';
  if (!ID.test(id)) return json({ error: 'Bad id' }, 400);
  const result = await get(`notes/${id}`, { access: 'private' }).catch(() => null);
  if (!result || result.statusCode !== 200) return json({ error: 'Not found' }, 404);
  return new Response(result.stream, {
    headers: {
      'Content-Type': 'application/octet-stream',
      'Cache-Control': 'public, max-age=31536000, immutable',
      'X-Content-Type-Options': 'nosniff',
      ...cors,
    },
  });
}
