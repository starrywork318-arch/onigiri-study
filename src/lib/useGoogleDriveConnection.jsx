import { useCallback, useEffect, useRef, useState } from "react";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { getDriveConnectionStatus } from "@/lib/study-fns";
import { GOOGLE_DRIVE_CONNECTOR_ID } from "@/lib/google-drive-config";

export default function useGoogleDriveConnection(open) {
  const { isAuthenticated, isLoadingAuth, navigateToLogin } = useAuth();
  const [connected, setConnected] = useState(false);
  const [statusReady, setStatusReady] = useState(false);
  const [checking, setChecking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [error, setError] = useState("");
  const popupTimer = useRef(null);

  const refresh = useCallback(async () => {
    if (!GOOGLE_DRIVE_CONNECTOR_ID || !isAuthenticated) return null;
    setChecking(true);
    setError("");
    try {
      const status = await getDriveConnectionStatus({ data: {} });
      setConnected(status.connected);
      setStatusReady(true);
      return status.connected;
    } catch (e) {
      setError(e?.message || "Could not check the Google Drive connection.");
      return null;
    } finally {
      setChecking(false);
    }
  }, [isAuthenticated]);

  useEffect(() => {
    if (!open || isLoadingAuth) return;
    if (!GOOGLE_DRIVE_CONNECTOR_ID || !isAuthenticated) {
      setConnected(false);
      setStatusReady(false);
      return;
    }
    setStatusReady(false);
    refresh();
  }, [open, isAuthenticated, isLoadingAuth, refresh]);

  useEffect(() => () => {
    if (popupTimer.current) clearInterval(popupTimer.current);
  }, []);

  const connect = useCallback((onConnected) => {
    if (!GOOGLE_DRIVE_CONNECTOR_ID) {
      setError("Google Drive is not configured. Register an app-user connector and set its ID before connecting.");
      return;
    }
    if (!isAuthenticated) {
      navigateToLogin();
      return;
    }

    const popup = window.open("about:blank", "_blank");
    if (!popup) {
      setError("Your browser blocked the Google sign-in popup. Allow popups for this app and retry.");
      return;
    }

    setBusy(true);
    setConnecting(true);
    setError("");
    base44.connectors.connectAppUser(GOOGLE_DRIVE_CONNECTOR_ID)
      .then((url) => {
        popup.location.href = url;
        if (popupTimer.current) clearInterval(popupTimer.current);
        popupTimer.current = setInterval(async () => {
          if (!popup.closed) return;
          clearInterval(popupTimer.current);
          popupTimer.current = null;
          setConnecting(false);
          const isConnected = await refresh();
          setBusy(false);
          if (isConnected) onConnected?.();
          else if (isConnected === false) setError("Google Drive was not connected. Complete consent in the popup and retry.");
        }, 500);
      })
      .catch((e) => {
        popup.close();
        setError(e?.message || "Could not start Google Drive authorization.");
        setBusy(false);
        setConnecting(false);
      });
  }, [isAuthenticated, navigateToLogin, refresh]);

  const disconnect = useCallback(async () => {
    setBusy(true);
    setError("");
    try {
      await base44.connectors.disconnectAppUser(GOOGLE_DRIVE_CONNECTOR_ID);
      setConnected(false);
    } catch (e) {
      setError(e?.message || "Could not disconnect Google Drive.");
    } finally {
      setBusy(false);
    }
  }, []);

  return {
    configured: Boolean(GOOGLE_DRIVE_CONNECTOR_ID),
    connected,
    statusReady,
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
  };
}
