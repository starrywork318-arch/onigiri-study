import { secrets } from "base44:runtime";
import { GOOGLE_DRIVE_CONNECTOR_SECRET_NAME, normalizeGoogleDriveConnectorConfig } from "./google-drive-config";

export function readGoogleDriveConnectorConfig() {
  return normalizeGoogleDriveConnectorConfig(secrets.get(GOOGLE_DRIVE_CONNECTOR_SECRET_NAME));
}
