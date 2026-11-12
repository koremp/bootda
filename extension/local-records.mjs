export function localRecordsKey(connection) {
  return connection
    ? "records:" + JSON.stringify([connection.origin, connection.userId])
    : "records";
}

// Collected but not yet approved records stay separate from saved/synced records.
export function collectedRecordsKey(storageKey) {
  return "collected:" + storageKey;
}

export function partialCollectedRecordsKey(storageKey) {
  return "partial-collected:" + storageKey;
}
