import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
const blueprintPath = path.resolve(process.cwd(), 'firebase-blueprint.json');
const indexesPath = path.resolve(process.cwd(), 'firestore.indexes.json');
const rulesSource = fs.readFileSync(rulesPath, 'utf8');
const blueprint = JSON.parse(fs.readFileSync(blueprintPath, 'utf8'));
const indexes = JSON.parse(fs.readFileSync(indexesPath, 'utf8'));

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

test('Dirty Dozen #1-#5: Player profile rules enforce strict owner-only writes (no admin bypass), verified email, 800 start ELO, bounded ELO reads/deltas', () => {
  assert.doesNotMatch(rulesSource, /isOwnerAdmin/);
  assert.doesNotMatch(rulesSource, /isObsidianGrantedPlayer/);
  assert.match(rulesSource, /request\.auth\.token\.email_verified == true/);
  assert.match(rulesSource, /data\.uid == playerId/);
  assert.match(rulesSource, /data\.uid == request\.auth\.uid/);
  assert.match(rulesSource, /request\.auth\.uid == playerId/);
  assert.match(rulesSource, /resource\.data\.elo >= 100 && resource\.data\.elo <= 4000/);
  assert.match(rulesSource, /incoming\(\)\.elo == 800/);
  assert.match(rulesSource, /incoming\(\)\.peakElo == 800/);
  assert.match(rulesSource, /incoming\(\)\.tier == 'Bronze Squire'/);
  assert.match(rulesSource, /incoming\(\)\.elo >= existing\(\)\.elo - 64/);
  assert.match(rulesSource, /incoming\(\)\.elo <= existing\(\)\.elo \+ 64/);
  assert.match(rulesSource, /data\.keys\(\)\.hasOnly\(/);
  assert.match(rulesSource, /affectedKeys\(\)\.hasOnly\(/);
});

test('Dirty Dozen #6-#12: Match, Move & MatchHistory rules enforce roomCode regex, atomic batch writes, eloAfter match, outcome winnerUid match, terminal lock, and server timestamps', () => {
  assert.match(rulesSource, /rank\.hasOnly\(\['r', 'n', 'b', 'q', 'k', 'c', 'v', 's', 'a', 'l', 'd'\]\)/);
  assert.match(rulesSource, /code\.matches\('\^\[A-Z0-9\]\{6\}\$'\)/);
  assert.match(rulesSource, /request\.auth\.uid != existing\(\)\.whiteUid/);
  assert.match(rulesSource, /existing\(\)\.status in \['waiting', 'active'\]/);
  assert.match(rulesSource, /existsAfter\(\/databases\/\$\(database\)\/documents\/matches\/\$\(matchId\)\/moves\/\$\(string\(incoming\(\)\.moveCount\)\)\)/);
  assert.match(rulesSource, /getAfter\(\/databases\/\$\(database\)\/documents\/matches\/\$\(matchId\)\)\.data\.moveCount == incoming\(\)\.seq/);
  assert.match(rulesSource, /existsAfter\(\/databases\/\$\(database\)\/documents\/players\/\$\(playerId\)\/matchHistory\/\$\(incoming\(\)\.lastSettledMatchId\)\)/);
  assert.match(rulesSource, /getAfter\(\/databases\/\$\(database\)\/documents\/players\/\$\(playerId\)\)\.data\.elo == incoming\(\)\.eloAfter/);
  assert.match(rulesSource, /isValidMoveOutcome\(incoming\(\)\.outcome, incoming\(\)\.winnerUid, existing\(\)\.whiteUid, existing\(\)\.blackUid\)/);
  assert.match(rulesSource, /allow list:\s*if isSignedIn\(\)\s*&& isValidId\(playerId\)\s*&& request\.auth\.uid == playerId\s*&& resource\.data\.playerUid == request\.auth\.uid;/);
  assert.match(rulesSource, /allow list:\s*if isSignedIn\(\)\s*&& isValidRoomCode\(matchId\)/);
  assert.match(rulesSource, /incoming\(\)\.createdAt == request\.time/);
  assert.match(rulesSource, /incoming\(\)\.updatedAt == request\.time/);
  assert.doesNotMatch(rulesSource, /allow list:\s*if isSignedIn\(\);/);
});

test('Composite indexes cover paginated leaderboard, ordered lobby, filtered active matches, and ordered moves', () => {
  const sig = (group: string, fields: string[]) => `${group}:${fields.join(',')}`;
  const defined = new Set(
    indexes.indexes.map((idx: { collectionGroup: string; fields: { fieldPath: string; order: string }[] }) =>
      sig(idx.collectionGroup, idx.fields.map((f) => `${f.fieldPath}:${f.order}`))
    )
  );
  assert.ok(defined.has('players:elo:DESCENDING,__name__:ASCENDING'));
  assert.ok(defined.has('matches:lobbyState:ASCENDING,updatedAt:DESCENDING'));
  assert.ok(defined.has('matches:whiteUid:ASCENDING,status:ASCENDING,updatedAt:DESCENDING'));
  assert.ok(defined.has('matches:blackUid:ASCENDING,status:ASCENDING,updatedAt:DESCENDING'));
  assert.ok(defined.has('moves:whiteUid:ASCENDING,seq:ASCENDING'));
  assert.ok(defined.has('moves:blackUid:ASCENDING,seq:ASCENDING'));
});
