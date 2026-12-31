import test from 'node:test';
import assert from 'node:assert/strict';
import { audit, corpus } from './loop-dump-audit.mjs';

for (const language of new Set(corpus.map(row => row.language))) {
  test(`Loop Dump (${language}) can preserve the intended splits even with no recommendations`, async () => {
    for (const row of corpus.filter(row => row.language === language)) {
      const { missed, forced } = await audit(row);
      assert.deepEqual(missed, [], 'No available split in ' + row.text);
      assert.deepEqual(forced, [], 'Unwanted split in ' + row.text);
    }
  });
}
