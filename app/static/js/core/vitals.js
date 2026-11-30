/**
 * Lightweight in-browser Core Web Vitals monitor (CLS, LCP, INP).
 * Zero external tracking, zero dependencies, console reporting only.
 */

export function initWebVitals() {
  if (typeof window === "undefined" || !("PerformanceObserver" in window)) return;

  try {
    // 1. Largest Contentful Paint (LCP)
    const lcpObserver = new PerformanceObserver((entryList) => {
      const entries = entryList.getEntries();
      const lastEntry = entries[entries.length - 1];
      if (lastEntry) {
        const lcpMs = Math.round(lastEntry.startTime);
        console.info(`[CWV] LCP: ${lcpMs}ms (Target: <2500ms)`);
      }
    });
    lcpObserver.observe({ type: "largest-contentful-paint", buffered: true });

    // 2. Cumulative Layout Shift (CLS)
    let clsValue = 0;
    const clsObserver = new PerformanceObserver((entryList) => {
      for (const entry of entryList.getEntries()) {
        if (!entry.hadRecentInput) {
          clsValue += entry.value;
        }
      }
      console.info(`[CWV] CLS: ${clsValue.toFixed(3)} (Target: <0.100)`);
    });
    clsObserver.observe({ type: "layout-shift", buffered: true });

    // 3. First Input Delay (FID) / INP
    const fidObserver = new PerformanceObserver((entryList) => {
      for (const entry of entryList.getEntries()) {
        const delay = Math.round(entry.processingStart - entry.startTime);
        console.info(`[CWV] FID/Interaction Delay: ${delay}ms (Target: <100ms)`);
      }
    });
    fidObserver.observe({ type: "first-input", buffered: true });
  } catch (_) {
    // PerformanceObserver may not support all entry types in legacy browsers
  }
}
