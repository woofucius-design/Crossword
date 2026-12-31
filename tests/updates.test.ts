import assert from 'node:assert/strict';
import { test } from 'node:test';
import { askBeside } from '@/components/askBeside';
import { entryOf } from '@/entryOf';

test('a page says which version of the site it is', () => {
  assert.equal(entryOf('<body><script src="/_expo/static/js/web/entry-9e2fcf9c.js" defer></script>'), 'entry-9e2fcf9c.js');
  assert.equal(entryOf('<p>Not found</p>'), undefined);
});

test('everyone is asked once whether they will share, whatever else is being asked', () => {
  assert.equal(askBeside(0, false), false, 'not before a first solve');
  assert.equal(askBeside(1, true), false, 'the first time, saving comes first');
  assert.equal(askBeside(1, false), true);
  assert.equal(askBeside(2, true), true, 'after that it no longer hides this');
});
