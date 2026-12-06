export const GOOGLE_DRIVE_CONNECTOR_SECRET_NAME = "VITE_BASE44_GOOGLE_DRIVE_CONNECTOR_ID";

export function normalizeGoogleDriveConnectorConfig(value) {
  const connectorId = typeof value === "string" ? value.trim() : "";
  return { configured: Boolean(connectorId), connectorId };
}
