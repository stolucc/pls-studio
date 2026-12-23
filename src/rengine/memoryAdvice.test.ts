// R in the browser running out of memory: the bridge's message says where the calculation can run instead.

import { describe, expect, it } from 'vitest';
import { withMemoryAdvice } from './bridge';

describe('withMemoryAdvice', () => {
  const oom = new Error('cannot allocate vector of size 7.6 Mb');
  it('points to desktop R when the calculation ran in the browser', () => {
    const e = withMemoryAdvice(oom, 'webr', { state: 'idle' }) as Error;
    expect(e.message).toMatch(
      /^cannot allocate vector of size 7\.6 Mb\. R in the browser has run out of memory/,
    );
    expect(e.message).toMatch(/choose Desktop R \(helper\) under R runs in/);
    expect(e.message).toMatch(/fewer replications or cases/);
    expect(e.cause).toBe(oom);
  });
  it('says why desktop R was not used when it was chosen', () => {
    const e = withMemoryAdvice(oom, 'helper', { state: 'down', message: 'not running' }) as Error;
    expect(e.message).toMatch(
      /Desktop R, which has the computer's memory, is not available \(not running\)/,
    );
  });
  it('leaves other errors as they are', () => {
    const other = new Error('dynamic Error: something else');
    expect(withMemoryAdvice(other, 'webr', { state: 'idle' })).toBe(other);
    expect(withMemoryAdvice('text', 'webr', { state: 'idle' })).toBe('text');
  });
});
