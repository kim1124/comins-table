import { useCallback, useEffect, useRef } from "react";

export function usePlaygroundDownload() {
  const downloadTimers = useRef(new Map<string, number>());

  useEffect(() => () => {
    const timers = downloadTimers.current;
    for (const [url, timer] of timers) {
      window.clearTimeout(timer);
      URL.revokeObjectURL(url);
    }
    timers.clear();
  }, []);

  return useCallback((blob: Blob, filename: string) => {
    const url = URL.createObjectURL(blob);
    const timers = downloadTimers.current;
    // Keep the URL alive while the browser accepts the download.
    const timer = window.setTimeout(() => {
      URL.revokeObjectURL(url);
      timers.delete(url);
    }, 1000);
    timers.set(url, timer);

    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.append(link);
    link.click();
    link.remove();
  }, []);
}
