# NOTES — Pulse

## Key design decisions

1. **Server owns billing.** The client never calculates charges. It sends a heartbeat and renders the balance, elapsed time, and call status returned by the API.
2. **Debit the first minute on connect.** Starting a call requires at least ₹1, and the backend debits ₹1 when the call becomes connected. The call's `billedMinutes` starts at 1.
3. **Idempotent heartbeat billing.** The server computes `requiredMinutes = max(1, ceil(elapsedSeconds / 60))`. It debits only `requiredMinutes - billedMinutes`, then updates `billedMinutes`. Repeating a heartbeat in the same minute therefore has no additional cost.
4. **No negative balance.** Before charging a newly started minute, the server checks whether the wallet can cover it. If not, the call is ended without another debit.
5. **Double-tap protection.** The backend returns the caller's existing active call instead of creating a second one. The mobile button is also disabled while a start request is in progress.
6. **In-memory storage.** The assessment permits an in-memory store. This keeps the small example easy to run, but data resets when the server restarts.

## AI-assisted development note

An unsafe billing approach would debit ₹1 on every heartbeat. That would overcharge users because heartbeats occur every 15 seconds. The implementation instead records `billedMinutes` on the server and charges only when the elapsed time crosses into a new started minute. I reviewed this rule against the two required billing tests.

## What I will verify before submission

- Run `npm test` in `backend/`.
- Test the mobile app against the backend using the phone's LAN IP.
- Confirm the wallet changes only from server responses.
- Record the requested 3–5 minute demo video.
- Be prepared to explain the billing reconciliation and make a small code change without AI.
