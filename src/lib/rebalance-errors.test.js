import test from "node:test";
import assert from "node:assert/strict";
import { getRebalanceActionErrorMessage, getRebalancePreviewErrorMessage } from "./rebalance-errors.js";

test("shows bounded actionable preview error details", () => {
  const result = getRebalancePreviewErrorMessage(
    new Error("Rebalance preview failed while saving the preview: permission denied"),
  );
  assert.match(result, /saving the preview: permission denied/);
  assert.ok(result.length < 300);
});

test("shows bounded apply details while redacting credential-like values", () => {
  const result = getRebalanceActionErrorMessage(
    "apply",
    new Error("Failed during batch update: Bearer abc.def and access_token=secret-value"),
  );
  assert.match(result, /Failed during batch update/);
  assert.doesNotMatch(result, /abc\.def|secret-value/);
  assert.ok(result.length < 300);
});

test("uses a generic action error when only an opaque transport failure is available", () => {
  assert.equal(
    getRebalanceActionErrorMessage("undo", new Error("Failed to fetch")),
    "Could not undo the rebalance.",
  );
});

test("uses a generic message for missing or unhelpful errors", () => {
  assert.equal(getRebalancePreviewErrorMessage(null), "Could not build a rebalance preview. Please try again.");
  assert.equal(
    getRebalancePreviewErrorMessage(new Error("Internal Server Error")),
    "Could not build a rebalance preview. Please try again.",
  );
});
