import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { invoke } from "@tauri-apps/api/core";
import { engineSetting, loadEngine, models, translationError, type Engine } from "../lib/translation";
import { setSettings } from "../lib/tauri";

export function TranslationSettings() {
  const { t } = useTranslation();
  const [engine, setEngine] = useState<Engine>(models[0]);
  const [configured, setConfigured] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(true);
  const [status, setStatus] = useState("");
  const [confirm, setConfirm] = useState(false);
  const password = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let current = true;
    Promise.all([loadEngine(), invoke<boolean>("translation_key_configured")])
      .then(([value, exists]) => {
        if (current) { setEngine(value); setConfigured(exists); }
      })
      .catch(error => { if (current) setStatus(translationError(error)); })
      .finally(() => { if (current) setBusy(false); });
    return () => { current = false; };
  }, []);

  function choose(value: Engine) {
    setEngine(value);
    setConfirm(false);
    setStatus("");
    if (password.current) password.current.value = "";
  }

  async function run(action: "save" | "test" | "clear") {
    setBusy(true);
    setConfirm(false);
    setStatus(action === "test" ? "testing" : "");
    try {
      if (action === "clear") {
        await invoke("clear_translation_key");
        setConfigured(false);
        if (password.current) password.current.value = "";
        setStatus("cleared");
      } else if (action === "test") {
        if (password.current?.value) { setStatus("saveFirst"); return; }
        await invoke("test_translation", { engine });
        setStatus("connected");
      } else {
        if (engine !== "apple" && password.current?.value) {
          await invoke("save_translation_key", { key: password.current.value });
          password.current.value = "";
          setConfigured(true);
        }
        await setSettings(engineSetting, engine);
        setStatus("saved");
      }
    } catch (error) {
      setStatus(translationError(error));
    } finally { setBusy(false); }
  }

  const button = "rounded-lg border border-border px-3 py-1.5 text-[12px] hover:bg-surface-hover disabled:opacity-50";
  const apple = engine === "apple";
  return <section>
    <h2 className="app-section-title mb-3">{t("reading.title")}</h2>
    <fieldset disabled={busy} className="app-panel space-y-3 p-4 text-[13px] text-primary">
      <div className="flex flex-wrap items-end gap-3">
        <label className="grid gap-1">{t("reading.provider")}
          <select className="app-input bg-background" value={apple ? "apple" : "deepseek"}
            onChange={e => choose(e.target.value === "apple" ? "apple" : models[0])}>
            <option value="deepseek">DeepSeek</option>
            <option value="apple">{t("reading.apple")}</option>
          </select>
        </label>
        {!apple && <>
          <label className="grid gap-1">{t("reading.model")}
            <select className="app-input bg-background" value={engine}
              onChange={e => choose(e.target.value as Engine)}>
              {models.map(model => <option key={model}>{model}</option>)}
            </select>
          </label>
          <label className="grid min-w-[200px] flex-1 gap-1">
            API Key · {t(configured === null ? "reading.unknown" : configured ? "reading.configured" : "reading.empty")}
            <input type="password" ref={password} spellCheck={false} autoComplete="new-password"
              className="app-input bg-background" onChange={() => { setConfirm(false); setStatus(""); }}
              placeholder={configured ? "••••••••   " + t("reading.replace") : t("reading.enter")} />
          </label>
        </>}
      </div>
      <p className="text-[12px] leading-5 text-secondary">{t(apple ? "reading.localNote" : "reading.cloudNote")}</p>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className="rounded-lg bg-accent px-3 py-1.5 text-[12px] text-white" onClick={() => run("save")}>{t("reading.save")}</button>
        <button type="button" className={button} onClick={() => run("test")}>{t("reading.test")}</button>
        {!apple && configured && <button type="button" className={button}
          onClick={() => confirm ? run("clear") : setConfirm(true)}>{t(confirm ? "reading.confirm" : "reading.clear")}</button>}
        {confirm && <button type="button" className={button} onClick={() => setConfirm(false)}>{t("common.cancel")}</button>}
        <span role="status" className="text-[12px] text-secondary">{status && t("reading." + status)}</span>
      </div>
    </fieldset>
  </section>;
}
