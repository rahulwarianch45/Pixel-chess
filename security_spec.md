# Security Specification — Aetheria Gambit Online Multiplayer & Leaderboard

## 1. Data Invariants & Master Source of Truth
1. **Public Player Profiles (`/players/{playerId}`)**:
   - Strictly PII-free (no `email`, `phone`, `address`).
   - Document ID `{playerId}` MUST equal `request.auth.uid` on create/update.
   - Users MUST be Google-authenticated with `request.auth.token.email_verified == true` for all writes.
   - Initial ELO MUST be `800` (`Bronze Squire`) on profile creation (`wins == 0`, `losses == 0`, `draws == 0`, `gamesPlayed == 0`, `streak == 0`, `peakElo == 800`).
   - Updates to ELO are bounded per write (`±64` max delta, clamped `[100, 4000]`), and `uid` and `createdAt` are immutable.
   - Public leaderboard list queries MUST evaluate `resource.data.elo >= 0` directly in rules.
2. **Per-Player Settlement History (`/players/{playerId}/matchHistory/{matchId}`)**:
   - Owned exclusively by `playerId == request.auth.uid`.
   - Create-only (immutable, no updates/deletes) so a completed match can NEVER be double-settled for duplicate ELO gains.
   - Master Gate: Parent match `/matches/{matchId}` MUST exist, MUST have `status == 'finished'`, and MUST include `playerId` as either `whiteUid` or `blackUid`.
   - Atomicity Guarantee: `existsAfter(/databases/$(database)/documents/players/$(playerId))` ensures profile sync occurs atomically.
3. **Online Match Rooms (`/matches/{matchId}`)**:
   - Document ID `{matchId}` MUST equal `roomCode` matching `^[A-Z0-9]{6}$`.
   - Create: Host MUST set `whiteUid == request.auth.uid`, `blackUid == ''`, `status == 'waiting'`, `turn == 'w'`, `moveCount == 0`, `outcome == 'ongoing'`, `winnerUid == ''`.
   - Action-based Updates (explicit `affectedKeys().hasOnly(...)` per action):
     - **Join**: Only when `existing().status == 'waiting'`, joining user `!= existing().whiteUid`, sets `blackUid == request.auth.uid`, `status == 'active'`, `lobbyState == 'active'`.
     - **Move / Power Action**: Only when `existing().status == 'active'`, actor matches active `existing().turn` (`whiteUid` if `'w'`, `blackUid` if `'b'`), `moveCount == existing().moveCount + 1`, and atomic move document exists via `existsAfter(/databases/$(database)/documents/matches/$(matchId)/moves/$(string(incoming().moveCount)))`.
     - **Resign**: Only when `existing().status == 'active'`, participant sets `status == 'finished'`, `lobbyState == 'finished'`, `outcome == ('resign_w' or 'resign_b')`, `winnerUid` set to opponent.
     - **Cancel Waiting Room**: Only `whiteUid` when `existing().status == 'waiting'`, sets `status == 'abandoned'`, `lobbyState == 'abandoned'`.
   - Terminal State Lock: Once `existing().status == 'finished' || existing().status == 'abandoned'`, ZERO further updates are permitted.
4. **Match Actions Subcollection (`/matches/{matchId}/moves/{moveId}`)**:
   - Master Gate: Parent `/matches/{matchId}` MUST exist and user MUST be `whiteUid` or `blackUid` of that match.
   - Create-only (immutable, no update/delete).
   - `actorUid == request.auth.uid`, `color` matches actor's faction (`'w'` for `whiteUid`, `'b'` for `blackUid`), `seq == parent.moveCount + 1`, `moveId == string(seq)`.
   - Atomicity Guarantee: `getAfter(/databases/$(database)/documents/matches/$(matchId)).data.moveCount == incoming().seq`.

## 2. The "Dirty Dozen" Adversarial Payloads (All MUST Fail with PERMISSION_DENIED)
1. **Identity Spoofing on Profile Create**: User A tries to create `/players/userB` with `uid: "userB"`.
2. **Self-Inflated Starting ELO**: User A creates `/players/userA` with `elo: 2500, wins: 99`.
3. **Shadow Field Injection on Profile**: User A creates/updates `/players/userA` with ghost key `isAdmin: true`.
4. **Unverified Email Spoof**: Request with `email_verified: false` attempts to write to `/players/{uid}`.
5. **ELO Jump / Value Poisoning**: User A updates `/players/userA` jumping `elo` from `800` to `3500` in one write or passing `elo: "high"`.
6. **Double-Settlement / Forged Match History**: User A creates `/players/userA/matchHistory/FAKE99` referencing a non-existent or unfinished match.
7. **ID Poisoning**: Attacker writes to `/matches/../../evil_1500_byte_id` (fails `isValidRoomCode`).
8. **Host Self-Join**: White player (`whiteUid == uid`) attempts to join their own match as `blackUid`.
9. **Out-of-Turn Move Hijack**: Black player attempts to submit a move action when `existing().turn == 'w'`.
10. **Orphaned / Non-Atomic Move Write**: Player creates `/matches/ABC123/moves/1` without atomically incrementing `matches/ABC123.moveCount` in the same batch.
11. **Terminal State Tampering**: Player tries to alter `winnerUid` or `outcome` on a match whose `existing().status == 'finished'`.
12. **Timestamp Forgery**: Client sends a forged past/future `createdAt` or `updatedAt` instead of `request.time`.
