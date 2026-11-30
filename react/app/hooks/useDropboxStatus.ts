import { useCallback, useEffect, useState } from "react";
import { API_URL } from "~/config/api";

export interface DropboxAccount {
  name: string;
  email: string;
}

// Same-origin in production (API_URL is empty), so fall back to the page's origin.
const API_ORIGIN = new URL(API_URL || window.location.origin).origin;

export function useDropboxStatus() {
  const [account, setAccount] = useState<DropboxAccount | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch(`${API_URL}/api/dropbox/status`);
      if (!response.ok) throw new Error(`Status check failed: ${response.status}`);
      const data = await response.json();
      setAccount(data.account);
      setError(null);
    } catch (e) {
      setAccount(null);
      setError("Can't reach the server");
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== API_ORIGIN) return;
      if (event.data?.type === "dropbox-connected") {
        refresh();
      } else if (event.data?.type === "dropbox-error") {
        setError("Dropbox authorization failed");
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [refresh]);

  const connect = () => {
    setError(null);
    const width = 600;
    const height = 720;
    const left = window.screenX + (window.outerWidth - width) / 2;
    const top = window.screenY + (window.outerHeight - height) / 2;
    const popup = window.open(
      `${API_URL}/auth/dropbox`,
      "dropbox-auth",
      `width=${width},height=${height},left=${left},top=${top}`,
    );
    if (!popup) setError("Popup blocked. Allow popups for this site.");
  };

  const disconnect = async () => {
    await fetch(`${API_URL}/auth/dropbox/disconnect`, { method: "POST" });
    setAccount(null);
  };

  return { account, connected: account !== null, loading, error, connect, disconnect, refresh };
}
