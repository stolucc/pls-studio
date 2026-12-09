// A connection whose access ends (member removed, session ended) is closed:
// while `ws` waits for the client's half of the closing handshake (up to 30 s)
// it still delivers the client's messages, and none of them may change the
// document. The client here is a raw TCP socket that never answers the close.

import crypto from 'node:crypto';
import net from 'node:net';
import * as encoding from 'lib0/encoding';
import * as syncProtocol from 'y-protocols/sync';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import * as Y from 'yjs';
import { ORIGIN, signedUp, startEnv, type Agent, type TestEnv } from './helpers.ts';

let env: TestEnv;
let owner: Agent;

const until = async (cond: () => boolean, ms = 5000) => {
  const t0 = Date.now();
  while (!cond()) {
    if (Date.now() - t0 > ms) throw new Error('timeout');
    await new Promise((r) => setTimeout(r, 20));
  }
};

const cookieOf = (a: Agent) =>
  a
    .cookie()
    .map((c) => `${c.name}=${c.value}`)
    .join('; ');

/** A masked binary WebSocket frame (as a client sends it). */
function frame(payload: Uint8Array) {
  const mask = crypto.randomBytes(4);
  const masked = Buffer.alloc(payload.length);
  for (let i = 0; i < payload.length; i++) masked[i] = payload[i] ^ mask[i % 4];
  const head =
    payload.length < 126
      ? Buffer.from([0x82, 0x80 | payload.length])
      : Buffer.from([0x82, 0x80 | 126, payload.length >> 8, payload.length & 0xff]);
  return Buffer.concat([head, mask, masked]);
}

/** A raw socket upgraded to a WebSocket; `closeFrames` counts close frames the server sent. */
function rawSocket(a: Agent, projectId: string) {
  return new Promise<{ socket: net.Socket; closeFrames: () => number }>((resolve, reject) => {
    let upgraded = false;
    let closes = 0;
    const socket = net.connect(env.port, '127.0.0.1', () => {
      socket.write(
        `GET /ws/projects/${projectId} HTTP/1.1\r\nHost: 127.0.0.1\r\nOrigin: ${ORIGIN}\r\nCookie: ${cookieOf(a)}\r\n` +
          `Upgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: ${crypto.randomBytes(16).toString('base64')}\r\nSec-WebSocket-Version: 13\r\n\r\n`,
      );
    });
    socket.on('data', (chunk) => {
      if (!upgraded) {
        if (!chunk.toString('latin1').startsWith('HTTP/1.1 101'))
          return reject(new Error(chunk.toString('latin1').split('\r\n')[0]));
        upgraded = true;
        resolve({ socket, closeFrames: () => closes });
        return;
      }
      // (the server's frames are unmasked; a close frame starts with 0x88)
      if (chunk.includes(0x88)) closes += 1;
    });
    socket.on('error', () => {});
  });
}

/** A sync message carrying an update that sets key `k` of the 'constructs' map. */
function updateMessage(k: string) {
  const doc = new Y.Doc();
  doc.getMap('constructs').set(k, k);
  const enc = encoding.createEncoder();
  encoding.writeVarUint(enc, 0);
  syncProtocol.writeUpdate(enc, Y.encodeStateAsUpdate(doc));
  return encoding.toUint8Array(enc);
}

/** A project of the owner's with `email` as an editor; returns its id and the editor's agent and id. */
async function sharedWith(email: string) {
  const member = await signedUp(env, email);
  const projectId = (await owner.post('/api/projects', { name: email })).body.id as string;
  await owner.post(`/api/projects/${projectId}/invitations`, { email, role: 'editor' });
  const token = decodeURIComponent(/invite=([^\s]+)/.exec(env.deps.mailer.outbox.at(-1)!.text)![1]);
  expect((await member.post(`/api/auth/invitations/${token}/accept`)).status).toBe(200);
  const memberId = (await env.db.query('SELECT id FROM users WHERE email = $1', [email])).rows[0]
    .id as string;
  return { projectId, member, memberId };
}

const keysOf = async (projectId: string) =>
  [...(await env.collab.rooms.get(projectId)!).doc.getMap('constructs').keys()].sort();

beforeAll(async () => {
  env = await startEnv();
  owner = await signedUp(env, 'owner@example.org');
});
afterAll(async () => {
  await env.close();
});

describe('connections whose access ended', () => {
  it('applies nothing a removed member sends after the close', async () => {
    const { projectId, member, memberId } = await sharedWith('removed@example.org');
    const { socket, closeFrames } = await rawSocket(member, projectId);
    socket.write(frame(updateMessage('before')));
    await new Promise((r) => setTimeout(r, 100));
    expect(await keysOf(projectId)).toEqual(['before']);

    expect((await owner.del(`/api/projects/${projectId}/members/${memberId}`)).status).toBe(200);
    await until(() => closeFrames() > 0);
    socket.write(frame(updateMessage('after')));
    await new Promise((r) => setTimeout(r, 200));
    expect(await keysOf(projectId)).toEqual(['before']);
    socket.destroy();
  });

  it('applies nothing a signed-out session sends after the close', async () => {
    const { projectId, member } = await sharedWith('signedout@example.org');
    const { socket, closeFrames } = await rawSocket(member, projectId);
    socket.write(frame(updateMessage('before')));
    await new Promise((r) => setTimeout(r, 100));
    expect(await keysOf(projectId)).toEqual(['before']);

    expect((await member.post('/api/auth/logout')).status).toBe(200);
    await until(() => closeFrames() > 0);
    socket.write(frame(updateMessage('after')));
    await new Promise((r) => setTimeout(r, 200));
    expect(await keysOf(projectId)).toEqual(['before']);
    socket.destroy();
  });

  it('applies nothing sent after the server refused a message', async () => {
    const { projectId, member } = await sharedWith('refused@example.org');
    const { socket, closeFrames } = await rawSocket(member, projectId);
    socket.write(frame(Uint8Array.from([0, 9, 9]))); // (an unknown sync message: closed with 1007)
    await until(() => closeFrames() > 0);
    socket.write(frame(updateMessage('after')));
    await new Promise((r) => setTimeout(r, 200));
    expect(await keysOf(projectId)).toEqual([]);
    socket.destroy();
  });
});
