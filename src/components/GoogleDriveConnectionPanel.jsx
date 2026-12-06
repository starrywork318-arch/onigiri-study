import { CheckCircle2, ExternalLink, HardDrive, Loader2, Unplug } from "lucide-react";

export default function GoogleDriveConnectionPanel({
  drive,
}) {
  const {
    configured,
    configReady,
    connected,
    checking,
    busy,
    connecting,
    error,
    isAuthenticated,
    isLoadingAuth,
    navigateToLogin,
    refresh,
    connect,
    disconnect,
  } = drive;

  return (
    <section className="rounded-2xl border border-[#E2D8C7] bg-white px-4 py-3">
      <div className="flex items-start gap-3">
        <HardDrive className="mt-0.5 h-4 w-4 shrink-0 text-[#2E4739]" />
        <div className="min-w-0 flex-1">
          <p className="text-[12px] font-semibold text-[#1E2A24]">Your Google Drive</p>
          {isLoadingAuth ? (
            <p className="mt-1 flex items-center gap-1.5 text-[10.5px] text-[#8A867C]">
              <Loader2 className="h-3 w-3 animate-spin" /> Checking sign-in…
            </p>
          ) : !isAuthenticated ? (
            <p className="mt-1 text-[10.5px] text-[#8A867C]">Sign in to check the Google Drive setup and connect your account.</p>
          ) : !configReady && error ? (
            <p className="mt-1 text-[10.5px] text-rose-700">{error}</p>
          ) : !configReady ? (
            <p className="mt-1 flex items-center gap-1.5 text-[10.5px] text-[#8A867C]">
              <Loader2 className="h-3 w-3 animate-spin" /> Checking Google Drive setup…
            </p>
          ) : !configured ? (
            <p className="mt-1 text-[10.5px] leading-relaxed text-[#8A867C]">
              Not configured yet. A workspace admin must register a Google Drive app-user connector and add its ID as the
              <code className="mx-1 rounded bg-[#F7F1E6] px-1">VITE_BASE44_GOOGLE_DRIVE_CONNECTOR_ID</code>
              Application Secret before Drive imports are available.
            </p>
          ) : checking || isLoadingAuth ? (
            <p className="mt-1 flex items-center gap-1.5 text-[10.5px] text-[#8A867C]">
              <Loader2 className="h-3 w-3 animate-spin" /> Checking connection…
            </p>
          ) : connecting ? (
            <p className="mt-1 text-[10.5px] text-[#8A867C]">Complete Google sign-in in the new tab; this panel refreshes when it closes.</p>
          ) : error ? (
            <p className="mt-1 text-[10.5px] text-rose-700">{error}</p>
          ) : connected ? (
            <p className="mt-1 flex items-center gap-1.5 text-[10.5px] text-[#55765C]">
              <CheckCircle2 className="h-3 w-3" /> Connected to your Google account. Only read-only Drive access is used.
            </p>
          ) : (
            <p className="mt-1 text-[10.5px] text-[#8A867C]">Connect your Google account to browse and import your files.</p>
          )}
        </div>
        {isAuthenticated && !configReady && error ? (
          <button type="button" onClick={refresh} disabled={checking} className="shrink-0 rounded-full border border-[#E2D8C7] px-2.5 py-1.5 text-[10px] font-medium text-[#2E4739] disabled:opacity-50">
            Retry
          </button>
        ) : configured && isAuthenticated && (
          error ? (
            <button type="button" onClick={refresh} disabled={checking} className="shrink-0 rounded-full border border-[#E2D8C7] px-2.5 py-1.5 text-[10px] font-medium text-[#2E4739] disabled:opacity-50">
              Retry
            </button>
          ) : connected ? (
            <button type="button" onClick={disconnect} disabled={busy || checking} className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[#E2D8C7] px-2.5 py-1.5 text-[10px] font-medium text-[#6B6A60] disabled:opacity-50">
              {busy ? <Loader2 className="h-3 w-3 animate-spin" /> : <Unplug className="h-3 w-3" />}
              Disconnect
            </button>
          ) : (
            <button type="button" onClick={() => connect()} disabled={busy || checking || isLoadingAuth} className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#2E4739] px-2.5 py-1.5 text-[10px] font-medium text-white disabled:opacity-50">
              {busy ? <Loader2 className="h-3 w-3 animate-spin" /> : <ExternalLink className="h-3 w-3" />}
              Connect
            </button>
          )
        )}
        {!isAuthenticated && !isLoadingAuth && (
          <button type="button" onClick={navigateToLogin} className="shrink-0 rounded-full bg-[#2E4739] px-2.5 py-1.5 text-[10px] font-medium text-white">
            Sign in
          </button>
        )}
      </div>
    </section>
  );
}
