import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
const blueprintPath = path.resolve(process.cwd(), 'firebase-blueprint.json');
const rulesSource = fs.readFileSync(rulesPath, 'utf8');
const blueprint = JSON.parse(fs.readFileSync(blueprintPath, 'utf8'));

test('Firestore rules enforce default-deny global safety net and rules_version 2', () => {
  assert.match(rulesSource, /rules_version\s*=\s*'2'/);
  assert.match(rulesSource, /match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;\s*\}/);
});

test('Every blueprint collection has an explicit match block in firestore.rules', () => {
  const paths = Object.keys(blueprint.firestore);
  assert.ok(paths.includes('/players/{playerId}'));
  assert.ok(paths.includes('/players/{playerId}/matchHistory/{matchId}'));
  assert.ok(paths.includes('/matches/{matchId}'));
  assert.ok(paths.includes('/matches/{matchId}/moves/{moveId}'));

  assert.match(rulesSource, /match \/players\/\{playerId\}/);
  assert.match(rulesSource, /match \/matchHistory\/\{matchId\}/);
  assert.match(rulesSource, /match \/matches\/\{matchId\}/);
  assert.match(rulesSource, /match \/moves\/\{moveId\}/);
});

test('Dirty Dozen #1-#5: Player profile rules enforce identity, verified email, 800 Bronze start ELO, strict keys, and bounded ELO deltas', () => {
  assert.match(rulesSource, /request\.auth\.token\.email_verified == true/);
  assert.match(rulesSource, /data\.uid == playerId/);
  assert.match(rulesSource, /data\.uid == request\.auth\.uid/);
  assert.match(rulesSource, /incoming\(\)\.elo == 800/);
  assert.match(rulesSource, /incoming\(\)\.peakElo == 800/);
  assert.match(rulesSource, /incoming\(\)\.tier == 'Bronze Squire'/);
  assert.match(rulesSource, /incoming\(\)\.elo >= existing\(\)\.elo - 64/);
  assert.match(rulesSource, /incoming\(\)\.elo <= existing\(\)\.elo \+ 64/);
  assert.match(rulesSource, /data\.keys\(\)\.hasOnly\(/);
  assert.match(rulesSource, /affectedKeys\(\)\.hasOnly\(/);
});

test('Dirty Dozen #6-#12: Match & Move rules enforce roomCode regex, atomic batch writes, terminal lock, and server timestamps', () => {
  assert.match(rulesSource, /code\.matches\('\^\[A-Z0-9\]\{6\}\$'\)/);
  assert.match(rulesSource, /request\.auth\.uid != existing\(\)\.whiteUid/);
  assert.match(rulesSource, /existing\(\)\.status in \['waiting', 'active'\]/);
  assert.match(rulesSource, /existsAfter\(\/databases\/\$\(database\)\/documents\/matches\/\$\(matchId\)\/moves\/\$\(string\(incoming\(\)\.moveCount\)\)\)/);
  assert.match(rulesSource, /getAfter\(\/databases\/\$\(database\)\/documents\/matches\/\$\(matchId\)\)\.data\.moveCount == incoming\(\)\.seq/);
  assert.match(rulesSource, /existsAfter\(\/databases\/\$\(database\)\/documents\/players\/\$\(playerId\)\/matchHistory\/\$\(incoming\(\)\.lastSettledMatchId\)\)/);
  assert.match(rulesSource, /incoming\(\)\.createdAt == request\.time/);
  assert.match(rulesSource, /incoming\(\)\.updatedAt == request\.time/);
  assert.doesNotMatch(rulesSource, /allow list:\s*if isSignedIn\(\);/);
});
