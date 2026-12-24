import test from 'node:test';
import assert from 'node:assert/strict';
import { ruleCheck } from '../../src/lib/moderation.js';

test('blocks abuse, leetspeak, spaced letters, threats', () => {
  for (const t of ['you are a stupid idiot', 'f u c k this', 'sh1t bowling', 'FUUUUCK', 'I will kill you', 'go die', 'tu madarchod hai', 'ur a loser']) {
    assert.equal(ruleCheck(t).allowed, false, t);
  }
});

test('allows normal banter (no false positives like "class" or "Scunthorpe")', () => {
  for (const t of ['What a SIX by Arjun!', 'that umpiring call was terrible', 'class act from the bowler', 'bowling is trash today', 'Assam tea break?', 'Come on Mumbai!!']) {
    assert.equal(ruleCheck(t).allowed, true, t);
  }
});
