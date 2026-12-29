// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { SkillMarkdown } from "./SkillMarkdown";

vi.mock("../lib/tauri", () => ({ getSettings: async () => "apple" }));
const invoke = vi.hoisted(() => vi.fn());
vi.mock("@tauri-apps/api/core", () => ({ invoke }));
vi.mock("react-i18next", () => ({ useTranslation: () => ({ t: (key: string) => key }) }));

let host: HTMLDivElement;
let root: Root;
beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.spyOn(navigator, "userAgent", "get").mockReturnValue("Macintosh");
  host = document.createElement("div");
  root = createRoot(host);
  invoke.mockReset();
});
afterEach(async () => {
  await act(async () => root.unmount());
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const render = (content: string) => act(async () => root.render(<SkillMarkdown content={content} />));
const click = (index: number) => act(async () => host.querySelectorAll("button")[index].click());

it("keeps the source DOM, code, paths and links, and reuses only current translations", async () => {
  const sample = "# Before doing anything\n\n- Read **the** [guide](./guide.md) at ./docs/help.md\n- Run `npm ci`\n\n```sh\ngit status\n```";
  await render(sample);
  const source = host.querySelector("h1")!.firstChild;
  const original = host.querySelector("article > div:last-child")!.innerHTML;
  expect(invoke).not.toHaveBeenCalled();
  invoke.mockResolvedValueOnce(["开始之前", "阅读指南", "运行"]);
  await click(1);
  expect(invoke).toHaveBeenCalledWith("translate_skill", { engine: "apple", document: "markdown", refresh: false, texts: ["Before doing anything", "Read the guide at ", "Run "] });
  expect([...host.querySelectorAll("[data-reading]")].map(n => n.textContent))
    .toEqual(["开始之前", "阅读指南./docs/help.md", "运行npm ci"]);
  expect(host.querySelector("a")!.getAttribute("href")).toBe("./guide.md");
  await click(0);
  expect(host.querySelector("h1")!.firstChild).toBe(source);
  expect(host.querySelector("article > div:last-child")!.className).toContain("hidden");
  await click(1);
  expect(invoke).toHaveBeenCalledTimes(1);
  const copy = host.querySelector("article > div:last-child")!.cloneNode(true) as HTMLElement;
  copy.querySelectorAll("[data-reading]").forEach(n => n.textContent = "");
  expect(copy.innerHTML).toEqual(original);
  await render("Changed paragraph");
  expect(host.textContent).not.toContain("开始之前");
  invoke.mockResolvedValueOnce(["修改后的段落"]);
  await click(1);
  expect(host.textContent).toContain("修改后的段落");
});

it("keeps the original on missing packs and retries failed text only", async () => {
  await render("One\n\nTwo");
  invoke.mockRejectedValueOnce("missing").mockResolvedValueOnce(["一", null]).mockResolvedValueOnce(["二"]);
  await click(1);
  expect(host.textContent).toContain("reading.missing");
  expect(host.textContent).toContain("One");
  await click(2);
  expect(host.textContent).toContain("reading.failed");
  await click(2);
  expect(invoke).toHaveBeenLastCalledWith("translate_skill", { engine: "apple", document: "markdown", refresh: false, texts: ["Two"] });
  expect(host.textContent).toContain("One一\nTwo二");
});

it("ignores late batches after switching documents and bounds large inputs", async () => {
  let release!: (result: string[]) => void;
  invoke.mockImplementationOnce(() => new Promise(resolve => { release = resolve; }));
  await render("Example text. ".repeat(3000));
  await click(1);
  const { texts } = invoke.mock.calls[0][1];
  expect(texts.length).toBeLessThanOrEqual(16);
  expect(texts.every((s: string) => s.length <= 1200)).toBe(true);
  await render("New document");
  await act(async () => release(["旧译文"]));
  expect(host.textContent).not.toContain("旧译文");
});

it("keeps the prior translation if an explicit refresh fails", async () => {
  await render("One");
  invoke.mockResolvedValueOnce(["一"]).mockRejectedValueOnce("auth");
  await click(1);
  await click(2);
  expect(invoke).toHaveBeenLastCalledWith("translate_skill", expect.objectContaining({ refresh: true }));
  expect(host.textContent).toContain("reading.auth");
  expect(host.textContent).toContain("reading.stale");
  expect(host.textContent).toContain("One一");
});

it("keeps inline secrets, command literals, link destinations and paths out of cloud requests", async () => {
  const { translate } = await import("./skillTranslation");
  await render("Read [help](https://example.com) then run `npm ci` in ./demo/README.md.");
  invoke.mockResolvedValueOnce(["阅读帮助，然后执行 [[0]]，位置为 [[1]]"]);
  await translate(host, new Map(), new AbortController().signal, "deepseek-flash", "doc", false);
  const payload = JSON.stringify(invoke.mock.calls[0][1]);
  expect(payload).not.toContain("https:");
  expect(payload).not.toContain("npm ci");
  expect(payload).not.toContain("README.md");
  expect(payload).toContain("[[0]]");
  expect(payload).toContain("[[1]]");
});
