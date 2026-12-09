import { beforeEach, describe, expect, it, vi } from 'vitest';
import { listRecent, resetRecentForTests, saveRecent } from '../recent';
import { useStore } from '../store';
import { ApiError } from './api';
import { useAuth, type CloudUser } from './auth';
import { keepable, keepInAccount, markInviteSignIn, resetKeepForTests, RETRY_MS } from './keep';

const user: CloudUser = {
  id: 'u1',
  email: 'a@b.c',
  display_name: 'A',
  totp_enabled: false,
  has_password: true,
  google_linked: false,
  email_verified: true,
};
const s = () => useStore.getState();
/** A share that behaves like shareCurrentProject: the project becomes a cloud project. */
const shared: string[] = [];
const share = async (u: CloudUser) => {
  shared.push(u.id);
  useStore.setState({
    projectId: 'cloud:p1',
    cloud: { projectId: 'p1', role: 'owner', status: 'connecting' },
  });
};

beforeEach(() => {
  s().newProject();
  useStore.setState({ toasts: [], cloud: null, example: null });
  useAuth.setState({ user: null });
  resetKeepForTests();
  resetRecentForTests();
  shared.length = 0;
});

describe('keeping projects in the account', () => {
  it('keeps nothing when signed out, or for an empty project, an example, or a project that is already in the cloud', async () => {
    s().addConstruct(0, 0, ['x1']);
    expect(await keepInAccount(share)).toBe(false);
    useAuth.setState({ user });
    s().newProject();
    expect(keepable()).toBe(false);
    s().addConstruct(0, 0, ['x1']);
    useStore.setState({ example: 'customer' });
    expect(keepable()).toBe(false);
    useStore.setState({ example: null, projectId: 'cloud:zz' });
    expect(keepable()).toBe(false);
    expect(shared).toEqual([]);
  });

  it('turns a local project with a model into a cloud project once, drops its local copy and says so', async () => {
    useAuth.setState({ user });
    s().addConstruct(0, 0, ['x1']);
    const local = s().projectId;
    await saveRecent({
      id: local,
      name: 'Mine',
      method: 'pls',
      updated: 1,
      constructs: 1,
      dataLabel: 'no data',
      text: '{}',
    });
    const [a, b] = await Promise.all([keepInAccount(share), keepInAccount(share)]); // concurrent calls share one attempt
    expect([a, b]).toEqual([true, true]);
    expect(shared).toEqual(['u1']);
    expect(s().projectId).toBe('cloud:p1');
    expect((await listRecent()).map((r) => r.id)).not.toContain(local);
    expect(s().toasts.at(-1)!.text).toContain('saved to your account');
    expect(await keepInAccount(share)).toBe(false); // already there
  });

  it('keeps the project when the person signs in with it open', async () => {
    s().setData(
      { names: ['a'], cols: [Float64Array.from([1, 2, 3])] },
      { fileName: 'd.csv', rows: 3, missingCells: 0, excluded: [] },
    );
    expect(keepable()).toBe(false);
    vi.stubGlobal('fetch', async () => new Response('{}', { status: 503 }));
    useAuth.setState({ user });
    expect(keepable()).toBe(true); // (the subscription then calls keepInAccount with the real share)
    await keepInAccount(); // (that attempt, refused by the stub: settled within this test)
    vi.unstubAllGlobals();
  });

  it('stops for an account that may not create projects (unverified), and waits a minute after other failures', async () => {
    useAuth.setState({ user });
    s().addConstruct(0, 0, ['x1']);
    expect(
      await keepInAccount(async () => {
        throw new ApiError('Verify your email address first.', 403, 'unverified');
      }),
    ).toBe(false);
    expect(s().toasts.at(-1)!.text).toContain('Verify your email address first');
    expect(keepable()).toBe(false);
    resetKeepForTests();
    expect(
      await keepInAccount(async () => {
        throw new Error('offline');
      }),
    ).toBe(false);
    expect(keepable()).toBe(false);
    expect(keepable(Date.now() + RETRY_MS + 1)).toBe(true);
  });

  it('keeps the local copy and says so when the server never confirmed the model', async () => {
    useAuth.setState({ user });
    s().addConstruct(0, 0, ['x1']);
    const local = s().projectId;
    await saveRecent({
      id: local,
      name: 'Mine',
      method: 'pls',
      updated: 1,
      constructs: 1,
      dataLabel: 'no data',
      text: '{}',
    });
    // Created on the server (the project is a cloud project now), then the sync failed.
    const failing = async (u: CloudUser) => {
      await share(u);
      throw new Error('The connection to the server closed.');
    };
    expect(await keepInAccount(failing)).toBe(false);
    expect((await listRecent()).map((r) => r.id)).toContain(local);
    expect(s().toasts.at(-1)!.text).toMatch(/could not be confirmed.*copy in Recent projects/);
  });

  it('keeps the local copy and stops trying when the project is shared without its dataset', async () => {
    useAuth.setState({ user });
    s().addConstruct(0, 0, ['x1']);
    const local = s().projectId;
    await saveRecent({
      id: local,
      name: 'Mine',
      method: 'pls',
      updated: 1,
      constructs: 1,
      dataLabel: 'd.csv',
      text: '{}',
    });
    const tooBig = async (u: CloudUser) => {
      await share(u);
      throw Object.assign(new Error('the dataset is larger than the server accepts'), {
        name: 'DatasetNotShared',
      });
    };
    expect(await keepInAccount(tooBig)).toBe(false);
    expect((await listRecent()).map((r) => r.id)).toContain(local);
    expect(s().toasts.at(-1)!.text).toMatch(/without its dataset: the dataset is larger/);
    // (the open project is the shared one now: no further attempt, so no second project)
    expect(keepable(Date.now() + RETRY_MS + 1)).toBe(false);
  });

  it('does not keep the open project when the sign-in was to accept an invitation, until it changes', async () => {
    // (the sign-in subscription uses the real share: record what it would send)
    const requests: string[] = [];
    vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
      requests.push(`${init?.method ?? 'GET'} ${url}`);
      return new Response('{}', { status: 500, headers: { 'content-type': 'application/json' } });
    });
    s().addConstruct(0, 0, ['x1']);
    markInviteSignIn();
    useAuth.setState({ user });
    await vi.dynamicImportSettled();
    await new Promise((r) => setTimeout(r, 50));
    vi.unstubAllGlobals();
    expect(requests).toEqual([]);
    expect(s().projectId.startsWith('cloud:')).toBe(false);
    expect(keepable()).toBe(false);
    // an edit afterwards: kept as any change of a signed-in person's project
    s().addConstruct(100, 0, ['y1']);
    expect(keepable()).toBe(true);
  });
});
