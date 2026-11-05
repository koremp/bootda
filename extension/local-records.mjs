export function localRecordsKey(connection) {
  return connection
    ? "records:" + JSON.stringify([connection.origin, connection.userId])
    : "records";
}
