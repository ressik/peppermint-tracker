// West Jordan is on Mountain Standard Time on Christmas Eve.
// Keep the Firestore request.time cutoff in sync (17:00 UTC).
export const deadline = '2026-12-24T10:00:00-07:00';
export const endTime = Date.parse(deadline);
export const gameEnded = () => Date.now() >= endTime;
