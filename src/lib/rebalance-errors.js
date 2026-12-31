const GENERIC_ERROR = "Could not build a rebalance preview. Please try again.";

function errorDetail(error) {
  const candidates = [
    error?.message,
    error?.response?.data?.message,
    error?.cause?.message,
  ];
  const raw = candidates.find((value) => typeof value === "string" && value.trim());
  if (!raw || /^(internal server error|failed to fetch|request failed)$/i.test(raw.trim())) return "";
  return raw
    .replace(/\bBearer\s+[A-Za-z0-9._~+/=-]+/gi, "Bearer [redacted]")
    .replace(/\b(?:ya29|gh[pousr]_[A-Za-z0-9_]{12,})\b/g, "[redacted]")
    .replace(/\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/g, "[redacted]")
    .replace(/(\b(?:access_token|token|key|secret)=)[^&\s]+/gi, "$1[redacted]")
    .slice(0, 240);
}

export function getRebalancePreviewErrorMessage(error) {
  const detail = errorDetail(error);
  return detail ? `${GENERIC_ERROR} Details: ${detail}` : GENERIC_ERROR;
}

export function getRebalanceActionErrorMessage(action, error) {
  const detail = errorDetail(error);
  const message = action === "undo" ? "Could not undo the rebalance." : "Could not apply the rebalance.";
  return detail ? `${message} Details: ${detail}` : message;
}
