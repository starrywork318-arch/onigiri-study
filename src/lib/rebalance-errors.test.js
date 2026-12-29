import test from "node:test";
import assert from "node:assert/strict";
import { getRebalancePreviewErrorMessage } from "./rebalance-errors.js";

test("shows bounded actionable preview error details", () => {
  const result = getRebalancePreviewErrorMessage(
    new Error("Rebalance preview failed while saving the preview: permission denied"),
  );
  assert.match(result, /saving the preview: permission denied/);
  assert.ok(result.length < 300);
});

test("uses a generic message for missing or unhelpful errors", () => {
  assert.equal(getRebalancePreviewErrorMessage(null), "Could not build a rebalance preview. Please try again.");
  assert.equal(
    getRebalancePreviewErrorMessage(new Error("Internal Server Error")),
    "Could not build a rebalance preview. Please try again.",
  );
});
