# Privacy and sync remediation proposal

This document is a proposal only. It does not change the live sync credential, the sync request shape, or hosting. Damian's separate approval is required before any of it is implemented.

Synthetic examples below are not real logs.

## What is already true

- The checklist config key can travel inside the existing full-snapshot sync.
- An empty incoming checklist object can replace a local checklist when the snapshot merge prefers the incoming copy.
- A failed pull can still leave an earlier success flag set, so a later push may send a full snapshot.
- Two devices that both edit while offline can overwrite each other's non-merged keys.
- Set-row duplicates are already skipped when the same set number and load arrive twice.
- Saved history and older checklist date keys are unioned on merge today. That behavior should stay.
- The sync credential is embedded in the static client. This proposal does not print it and does not rotate it.

## (a) Private checklist protection

Keep checklist items in a device-only key that the snapshot builder skips, the same way the rest-timer key is already skipped. A separate export action can include the checklist only when the person chooses a private backup. Tests should use a fictional item named "Sample check" with no dose.

## (b) Old remote data overwriting newer local settings

For settings keys, merge by an explicit `updatedAt` on the setting, and keep the newer one. An empty factory object must not replace a non-empty local list. Add a test where the remote checklist is `[]` with an older timestamp and the local checklist has one fictional item. The local item must remain.

## (c) Failed sync after an earlier success

Clear the "pull succeeded" flag when a pull fails, and do not push a full snapshot until a pull has succeeded in the current online session. Add a test that fails the first pull, writes a local set, and asserts that no PUT is sent until a later pull succeeds.

## (d) Two devices changing offline

Keep the current set-row merge for workout rows. For settings, use the per-key timestamp from (b). Do not last-writer-wins the whole snapshot. A test can put set 1 on device A and set 2 on device B, then reconnect both against a mock bin and expect both sets.

## (e) Duplicate prevention

Keep the existing same-set skip. Reconnect should pull, merge, then push the merged snapshot once. The offline test already checks that one logged set stays one row. Extend it only with synthetic loads.

## (f) Preserving historical records

Do not delete `m165-history` or `m165-pep-YYYY-MM-DD` keys on sync, import, or upgrade. Seeds in the public file should stay empty so a new browser does not receive another person's log. Existing browser and remote copies stay until the owner deletes them.

## (g) Secure credential management

Move the sync credential out of the static page. On a free plan that can mean a small worker the owner controls, or typing the access key into the device and storing it only in local storage. Do not rotate or remove the current credential until a replacement is approved and both devices are paired to it. Do not put the value in docs, tests, or commits.

## (h) Free-plan compatibility

Stay on the current free JSON store and a static host. The proposal uses the same GET/PUT snapshot the app already sends. No new paid service is required. Mock the host in tests.

## Prior public git exposure

Removing personal seeds from new commits does not erase them from older commits that are already on the remote. Those commits remain readable by anyone who can clone the repository or view old files. Addressing that requires a separate decision from Damian: whether to rewrite published history, make the repository private, or leave history as-is and only stop adding new copies. This branch does not rewrite history and does not change repository visibility.
