import { useEffect, useRef, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { translate } from "./skillTranslation";
import { loadEngine, translationError, type Engine } from "../lib/translation";

export function SkillReading({ children, documentId }: { children: ReactNode; documentId: string }) {
  const { t } = useTranslation();
  const body = useRef<HTMLDivElement>(null);
  const cache = useRef(new Map<string, string>());
  const [engine, setEngine] = useState<Engine>();
  const [enabled, setEnabled] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [status, setStatus] = useState("");
  const force = useRef(false);
  const [stale, setStale] = useState(false);
  useEffect(() => {
    let current = true;
    loadEngine().then(value => { if (current) setEngine(value); })
      .catch(() => { if (current) setStatus("failed"); });
    return () => { current = false; };
  }, []);
  useEffect(() => {
    if (!enabled || !engine) return;
    const controller = new AbortController();
    const { signal } = controller;
    const refresh = force.current;
    force.current = false;
    translate(body.current!, cache.current, signal, engine, documentId, refresh).then(
      () => { if (!signal.aborted) { setStatus(""); setStale(false); } },
      error => {
        if (!signal.aborted) {
          setStatus(translationError(error));
          if (refresh) setStale(true);
        }
      }
    );
    return () => controller.abort();
  }, [enabled, attempt, children, engine, documentId]);

  function start(refresh = false) {
    force.current = refresh;
    setEnabled(true);
    setStatus(engine === "apple" ? "loading" : "cloudLoading");
    setAttempt(n => n + 1);
  }
  const busy = status === "loading" || status === "cloudLoading";
  return <>
    <div className="sticky top-0 z-10 mb-3 flex flex-wrap items-center gap-2 bg-surface py-2 text-[12px]">
      <button type="button" className="rounded-md px-2 py-1 aria-pressed:bg-surface-hover aria-pressed:text-accent-light"
        aria-pressed={!enabled} onClick={() => setEnabled(false)}>{t("reading.original")}</button>
      <button type="button" className="rounded-md px-2 py-1 aria-pressed:bg-surface-hover aria-pressed:text-accent-light"
        disabled={!engine} aria-pressed={enabled} onClick={() => { if (!enabled) start(); }}>{t("reading.bilingual")}</button>
      {engine && <span className="text-muted">{engine === "apple" ? t("reading.apple") : t("reading.cloud", { model: engine })}</span>}
      {(enabled || !engine) && status && <span role="status">{t("reading." + status)} {stale && t("reading.stale")}</span>}
      {enabled && !busy && <button type="button" className="text-accent-light underline"
        onClick={() => start(!status || stale)}>{t(status ? "reading.retry" : "reading.refresh")}</button>}
    </div>
    <div ref={body} className={enabled ? "" : "[&_[data-reading]]:hidden"}>{children}</div>
  </>;
}
