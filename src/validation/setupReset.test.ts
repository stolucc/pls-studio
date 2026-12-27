// setup.ts ends every test, recording or not: an example a test declared does not carry over to the next test,
// where cite() would otherwise refuse a feature citation as if it were inside that example's test.
import { describe, expect, it } from 'vitest';
import { current } from './collector';
import type { Check } from './types';

describe('the end of a test without recording', () => {
  it('a test leaves an example declared', () => {
    current.example = { passed: true } as unknown as Check;
    expect(current.example).not.toBeNull();
  });

  it('the next test starts with none', () => {
    expect(current.example).toBeNull();
    expect(current.source).toBeNull();
  });
});
