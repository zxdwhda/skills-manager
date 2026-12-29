// @vitest-environment jsdom
import { act } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { mount, cleanup } from "../test-utils/mount";
import { TranslationSettings } from "./TranslationSettings";

const invoke = vi.hoisted(() => vi.fn());
vi.mock("@tauri-apps/api/core", () => ({ invoke }));
vi.mock("react-i18next", () => ({ useTranslation: () => ({ t: (key: string) => key }) }));

afterEach(cleanup);

it("saves the selected provider across remounts and never returns saved secrets to the form", async () => {
  let engine: string | null = null;
  let configured = false;
  invoke.mockImplementation(async (cmd, args) => {
    if (cmd === "get_settings") return engine;
    if (cmd === "set_settings") {
      expect(args.key).toBe("reading_engine");
      engine = args.value;
    }
    if (cmd === "translation_key_configured") return configured;
    if (cmd === "save_translation_key") configured = true;
    if (cmd === "clear_translation_key") configured = false;
    if (cmd === "test_translation") throw "auth";
  });
  const open = async () => {
    const host = mount(<TranslationSettings />);
    await act(async () => {});
    return host;
  };
  let host = await open();
  const button = async (name: string) => {
    const element = [...host.querySelectorAll("button")].find(b => b.textContent === "reading." + name)!;
    await act(async () => element.click());
  };
  const choose = async (index: number, value: string) => {
    const select = host.querySelectorAll("select")[index];
    select.value = value;
    await act(async () => { select.dispatchEvent(new Event("change", { bubbles: true })); });
  };
  expect(host.querySelectorAll("select")[1].value).toBe("deepseek-flash");
  await choose(1, "deepseek-v4-pro");
  for (const value of ["mock-initial-entry", "mock-replacement"]) {
    const input = host.querySelector("input")!;
    expect(input.type).toBe("password");
    input.value = value;
    await button("save");
    expect(input.value).toBe("");
    expect(host.textContent).not.toContain(value);
    expect(invoke).toHaveBeenCalledWith("save_translation_key", { key: value });
  }
  cleanup();
  host = await open();
  expect(host.querySelectorAll("select")[1].value).toBe("deepseek-v4-pro");
  expect(host.querySelector("input")!.value).toBe("");
  expect(host.textContent).toContain("reading.configured");
  await button("test");
  expect(host.textContent).toContain("reading.auth");
  await button("clear");
  expect(configured).toBe(true);
  await button("confirm");
  expect(configured).toBe(false);
  await choose(0, "apple");
  await button("save");
  cleanup();
  host = await open();
  expect(host.querySelector("select")!.value).toBe("apple");
  expect(host.querySelector("input")).toBeNull();
});
