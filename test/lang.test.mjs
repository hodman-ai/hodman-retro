import assert from "node:assert/strict";
import { test } from "node:test";

import { detectLanguage, uiLang } from "../dist/lang.js";

const msg = (text) => ({ text });

test("detects the language people write to agents in", () => {
  assert.equal(detectLanguage([msg("Сделай, пожалуйста, кнопку синей и проверь сборку"), msg("Почему падает тест в src/app.ts?")]), "ru");
  assert.equal(detectLanguage([msg("Please make the button blue and check the build"), msg("Why does the test fail?")]), "en");
  assert.equal(detectLanguage([msg("Puedes hacer que el botón sea azul para la página de inicio?")]), "es");
  assert.equal(detectLanguage([msg("ok")]), null);
});

test("falls back to English labels for languages without a UI translation", () => {
  assert.equal(uiLang("ru"), "ru");
  assert.equal(uiLang("es"), "en");
});
