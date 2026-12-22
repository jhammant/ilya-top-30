// Renders app/layout.tsx with its app components stubbed out, to check what
// ends up in the page for a given set of build settings.
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { test } from "node:test";
import vm from "node:vm";

const require = createRequire(import.meta.url);
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
const ts = require("typescript");

const source = readFileSync(new URL("../app/layout.tsx", import.meta.url), "utf8");
const { outputText } = ts.transpileModule(source, {
  compilerOptions: {
    module: ts.ModuleKind.CommonJS,
    target: ts.ScriptTarget.ES2022,
    jsx: ts.JsxEmit.ReactJSX,
    esModuleInterop: true,
  },
});

const passThrough = ({ children }) => children ?? null;
const stubs = {
  "next/font/google": { Inter: () => ({ className: "font" }) },
  "next/script": ({ src, id, children }) => React.createElement("script", { src, id }, children),
  "@/context/GlobalContext": { GlobalProvider: passThrough },
  "@/context/LearningContext": { LearningProvider: passThrough },
};

function loadLayout(env) {
  const exports = {};
  const load = (name) => {
    if (name in stubs) return stubs[name];
    if (name.startsWith("@/") || name.endsWith(".css")) return passThrough;
    return require(name);
  };
  vm.runInNewContext(outputText, { exports, require: load, process: { env }, URL });
  return exports;
}

function renderPage(env) {
  const { default: RootLayout } = loadLayout(env);
  return renderToStaticMarkup(React.createElement(RootLayout, null, "page"));
}

for (const [name, env] of [
  ["unset", {}],
  ["empty", { NEXT_PUBLIC_ANALYTICS_SCRIPT: "", NEXT_PUBLIC_GA_MEASUREMENT_ID: "" }],
]) {
  test(`no scripts are added when the analytics settings are ${name}`, () => {
    const html = renderPage(env);

    assert.match(html, /page/);
    assert.doesNotMatch(html, /<script/);
  });
}

test("the page-view script is added once when its address is set", () => {
  const address = "https://stats.example.com/a.js";

  const html = renderPage({ NEXT_PUBLIC_ANALYTICS_SCRIPT: address });

  assert.equal(html.split(address).length - 1, 1);
  assert.doesNotMatch(html, /googletagmanager/);
});

test("Google Analytics is added when its measurement ID is set", () => {
  const html = renderPage({ NEXT_PUBLIC_GA_MEASUREMENT_ID: "G-EXAMPLE" });

  assert.match(html, /gtag\/js\?id=G-EXAMPLE/);
  assert.match(html, /gtag\('config', 'G-EXAMPLE'\)/);
});

test("link previews have a title, description and an image that exists", () => {
  const { metadata } = loadLayout({ NEXT_PUBLIC_APP_URL: "https://papers.example.com" });

  const [image] = metadata.openGraph.images;
  assert.ok(metadata.openGraph.title);
  assert.ok(metadata.openGraph.description);
  assert.equal(metadata.metadataBase.href, "https://papers.example.com/");
  assert.ok(existsSync(new URL(`../public${image.url}`, import.meta.url)));
});
