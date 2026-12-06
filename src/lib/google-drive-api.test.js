import test from "node:test";
import assert from "node:assert/strict";
import { buildGoogleDriveListParams, formatGoogleDriveError } from "./google-drive-api.js";

test("lists My Drive root with shared-drive support and the expected fields", () => {
  const params = buildGoogleDriveListParams({});
  assert.equal(params.get("q"), "trashed=false and 'root' in parents");
  assert.equal(params.get("supportsAllDrives"), "true");
  assert.equal(params.get("includeItemsFromAllDrives"), "true");
  assert.equal(params.get("fields"), "nextPageToken,files(id,name,mimeType,size,modifiedTime)");
});

test("escapes query literals and preserves pagination", () => {
  const params = buildGoogleDriveListParams({
    query: "user's \\ notes",
    pageToken: "page-2",
  });
  assert.equal(params.get("q"), "trashed=false and name contains 'user\\'s \\\\ notes'");
  assert.equal(params.get("pageToken"), "page-2");
});

test("includes Google's bounded reason and message in API errors", () => {
  assert.equal(
    formatGoogleDriveError(403, {
      error: {
        errors: [{ reason: "insufficientPermissions" }],
        message: "The user does not have sufficient permissions for this file.",
      },
    }),
    "Google Drive 403 (insufficientPermissions: The user does not have sufficient permissions for this file.)",
  );
  assert.equal(formatGoogleDriveError(403, null), "Google Drive 403");
});
