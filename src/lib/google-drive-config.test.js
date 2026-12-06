import test from "node:test";
import assert from "node:assert/strict";
import { normalizeGoogleDriveConnectorConfig } from "./google-drive-config.js";

test("normalizes the public connector ID from the runtime secret", () => {
  assert.deepEqual(normalizeGoogleDriveConnectorConfig("  connector-123  "), {
    configured: true,
    connectorId: "connector-123",
  });
});

test("reports missing or blank connector IDs as unconfigured", () => {
  assert.deepEqual(normalizeGoogleDriveConnectorConfig(undefined), { configured: false, connectorId: "" });
  assert.deepEqual(normalizeGoogleDriveConnectorConfig("  "), { configured: false, connectorId: "" });
});
