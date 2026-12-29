import { useEffect, useRef, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { translate } from "./skillTranslation";

export function SkillReading({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const body = useRef<HTMLDivElement>(null);
  const cache = useRef(new Map<string, string>());
  const [enabled, setEnabled] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [status, setStatus] = useState("");
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    const { signal } = controller;
    translate(body.current!, cache.current, signal).then(
      () => { if (!signal.aborted) setStatus(""); },
      error => { if (!signal.aborted) setStatus(error === "missing" || error === "unsupported" ? error : "failed"); }
    );
    return () => controller.abort();
  }, [enabled, attempt, children]);

  function start() {
    setEnabled(true);
    setStatus("loading");
    setAttempt(n => n + 1);
  }
  return <>
    <div className="sticky top-0 z-10 mb-3 flex flex-wrap items-center gap-2 bg-surface py-2 text-[12px]">
      <button type="button" className="rounded-md px-2 py-1 aria-pressed:bg-surface-hover aria-pressed:text-accent-light"
        aria-pressed={!enabled} onClick={() => setEnabled(false)}>{t("reading.original")}</button>
      <button type="button" className="rounded-md px-2 py-1 aria-pressed:bg-surface-hover aria-pressed:text-accent-light"
        aria-pressed={enabled} onClick={() => { if (!enabled) start(); }}>{t("reading.bilingual")}</button>
      {enabled && status && <span role="status">{t("reading." + status)}</span>}
      {enabled && status && status !== "loading" &&
        <button type="button" className="text-accent-light underline" onClick={start}>{t("reading.retry")}</button>}
    </div>
    <div ref={body} className={enabled ? "" : "[&_[data-reading]]:hidden"}>{children}</div>
  </>;
}
