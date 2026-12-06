const DRIVE_FIELDS = "nextPageToken,files(id,name,mimeType,size,modifiedTime)";

function escapeQueryLiteral(value) {
  return String(value).replace(/\\/g, "\\\\").replace(/'/g, "\\'");
}

export function buildGoogleDriveListParams({ query, parentId, pageToken } = {}) {
  const params = new URLSearchParams({
    pageSize: "100",
    orderBy: "folder,modifiedTime desc",
    fields: DRIVE_FIELDS,
    supportsAllDrives: "true",
    includeItemsFromAllDrives: "true",
  });

  if (query) {
    params.set("q", `trashed=false and name contains '${escapeQueryLiteral(query)}'`);
  } else {
    params.set("q", `trashed=false and '${escapeQueryLiteral(parentId || "root")}' in parents`);
  }
  if (pageToken) params.set("pageToken", pageToken);
  return params;
}

export function formatGoogleDriveError(status, body) {
  const googleError = body?.error;
  const errors = Array.isArray(googleError?.errors) ? googleError.errors : [];
  const reason = errors.find((item) => typeof item?.reason === "string")?.reason;
  const message = typeof googleError?.message === "string" ? googleError.message : "";
  const details = [reason, message].filter((value, index, values) => value && values.indexOf(value) === index).join(": ");
  return `Google Drive ${status}${details ? ` (${details.slice(0, 400)})` : ""}`;
}
