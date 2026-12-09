// A signed-in person's projects live in their account. The first autosave of
// a local project that has something in it (a model or data; not an example)
// turns it into a cloud project (shareCurrentProject: created on the server,
// the dataset uploaded encrypted, a live session that syncs every change), so
// it is on the home screen of every computer they sign in on. Signing in with
// such a project open keeps it at once, unless the sign-in was to accept an
// invitation (see markInviteSignIn).

import { removeRecent } from '../recent';
import { useStore } from '../store';
import { ApiError } from './api';
import { useAuth, type CloudUser } from './auth';

/** How long to wait after a failure (offline, server error) before trying again. */
export const RETRY_MS = 60_000;

let inFlight: Promise<boolean> | null = null;
/** The user whose account refused (unverified): no more attempts for them this session. */
let blockedFor: string | null = null;
let lastFailure = 0;
/** The next sign-in is to accept an invitation (invites.ts): it does not keep the open project. */
let inviteSignIn = false;
/**
 * The local project that was open at such a sign-in, as it was then: not kept automatically
 * until it changes (then autosave keeps it, as any change of a signed-in person's project).
 */
let spared: { projectId: string; model: unknown; data: unknown } | null = null;

/**
 * The person is asked to sign in to accept an invitation. They came for someone else's
 * project: uploading the one that happens to be open here, unasked, is not what they meant.
 */
export function markInviteSignIn() {
  inviteSignIn = true;
}

/** Whether the open project is one to keep now. */
export function keepable(now = Date.now()): boolean {
  const s = useStore.getState();
  const user = useAuth.getState().user;
  if (!user || user.id === blockedFor || now - lastFailure < RETRY_MS) return false;
  if (s.cloud || s.projectId.startsWith('cloud:') || s.example) return false;
  if (
    spared &&
    spared.projectId === s.projectId &&
    spared.model === s.model &&
    spared.data === s.data
  )
    return false;
  return s.model.constructs.length > 0 || s.data !== null;
}

const defaultShare = async (user: CloudUser) => {
  await (await import('./collab')).shareCurrentProject(user);
};

/** Keep the open project in the account (once; concurrent calls share one attempt). Resolves whether it was kept now. */
export function keepInAccount(
  share: (user: CloudUser) => Promise<void> = defaultShare,
): Promise<boolean> {
  if (inFlight) return inFlight;
  if (!keepable()) return Promise.resolve(false);
  const s = useStore.getState();
  const user = useAuth.getState().user!;
  const localId = s.projectId;
  const name = s.projectName;
  inFlight = (async () => {
    try {
      await share(user);
      // The local copy is superseded (a cloud project keeps no copy in the browser: its data are encrypted on the server).
      await removeRecent(localId);
      useStore
        .getState()
        .toast(
          'success',
          `“${name}” is saved to your account: it is on your home screen and syncs as you work.`,
        );
      return true;
    } catch (e) {
      if ((e as Error).name === 'DatasetNotShared') {
        // (collab.ts: the project is in the account and syncs, but without its data; it is not
        //  tried again, so the local copy, which has them, stays)
        useStore
          .getState()
          .toast(
            'info',
            `“${name}” is saved to your account without its dataset: ${(e as Error).message}. Its copy with the data stays in Recent projects in this browser.`,
          );
      } else if (e instanceof ApiError && e.status === 403) {
        blockedFor = user.id;
        useStore
          .getState()
          .toast('info', `${e.message} Until then this project is kept in this browser only.`);
      } else {
        lastFailure = Date.now();
        // Created on the server, but the model was not confirmed there: the local copy stays.
        if (useStore.getState().projectId.startsWith('cloud:'))
          useStore
            .getState()
            .toast(
              'info',
              `“${name}” could not be confirmed in your account yet (${(e as Error).message}). Its copy in Recent projects in this browser is kept.`,
            );
      }
      return false;
    } finally {
      inFlight = null;
    }
  })();
  return inFlight;
}

export function resetKeepForTests() {
  inFlight = null;
  blockedFor = null;
  lastFailure = 0;
  inviteSignIn = false;
  spared = null;
}

// Signing in keeps the project that is open (not when it was to accept an invitation);
// every later change goes through autosave (io.ts).
useAuth.subscribe((s, prev) => {
  if (!s.user || prev.user) return;
  if (inviteSignIn) {
    inviteSignIn = false;
    const st = useStore.getState();
    spared = { projectId: st.projectId, model: st.model, data: st.data };
    return;
  }
  void keepInAccount();
});
