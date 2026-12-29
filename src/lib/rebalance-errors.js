const GENERIC_ERROR = "Could not build a rebalance preview. Please try again.";

export function getRebalancePreviewErrorMessage(error) {
  const detail = typeof error?.message === "string" ? error.message.trim() : "";
  if (!detail || /^(internal server error|failed to fetch|request failed)$/i.test(detail)) {
    return GENERIC_ERROR;
  }
  return `${GENERIC_ERROR} Details: ${detail.slice(0, 240)}`;
}
