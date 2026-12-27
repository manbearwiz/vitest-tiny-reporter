import { it } from 'vitest';

it('is never collected', () => {});

throw new Error('fails to load');
