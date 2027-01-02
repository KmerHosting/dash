import { describe, expect, it } from 'vitest';
import { storageLine, storageOf } from '@/components/hosting-advice';

// A plan records its storage in MB or in GB: 1 GB reads the same in both.
describe('hosting storage label', () => {
  it.each([{ storage_mb: 1024, storage_gb: null }, { storage_mb: null, storage_gb: 1 }])('shows 1 GB for %o', (plan) => {
    expect(storageOf(plan)).toBe('1 GB');
    expect(storageLine(plan)).toBe('1 GB storage');
  });

  it('keeps 50 MB', () => {
    expect(storageOf({ storage_mb: 50 })).toBe('50 MB');
    expect(storageLine({ storage_mb: 50 })).toBe('50 MB storage');
  });
});
