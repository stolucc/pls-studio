// R error messages as the user reads them: without R's call prefix or lavaan's internal function
// name, on one line, and explained when lavaan stops with a message the app explains as a warning.

import { describe, expect, it } from 'vitest';
import { rMessage } from './bridge';

describe('rMessage', () => {
  it('drops R’s call prefix and keeps the app’s own refusals as they are', () => {
    expect(rMessage(new Error('Error in ps_cb(req): Choose the outcome.'))).toBe(
      'Choose the outcome.',
    );
    expect(rMessage(new Error('Error: Not free labelled parameters of the model: zz'))).toBe(
      'Not free labelled parameters of the model: zz',
    );
    expect(rMessage('plain text')).toBe('plain text');
  });

  it('explains a sample covariance matrix that is not positive definite (pairwise deletion)', () => {
    // lavaan 0.7's error, as the corpus replay under pairwise deletion met it
    const m = rMessage(
      new Error(
        'lavaan->lav_samp_icov():  \n   sample covariance matrix is not positive-definite ',
      ),
    );
    expect(m).toMatch(
      /^sample covariance matrix is not positive-definite\. The problem is in the data/,
    );
    expect(m).toMatch(/instead of pairwise deletion/);
    expect(m).not.toMatch(/lav_samp_icov|\n/);
  });
});
