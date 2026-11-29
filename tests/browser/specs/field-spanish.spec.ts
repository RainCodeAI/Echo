import { test } from "@playwright/test";
import { check, fieldState, iPhone, resetFieldState, setFieldState, watchErrors } from "../helpers";

/** Crew page in Spanish: switch, remembered choice, phone language, consent notice, recorder, errors. */
test.use({
  ...iPhone,
  permissions: ["microphone"],
  launchOptions: { args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"] },
});

const APP = "/field-entry.html";

test("crew page in Spanish", async ({ context, request }) => {
  test.setTimeout(60_000);
  await resetFieldState(request);
  await setFieldState(request, { noticeAcked: false });
  const errors: string[] = [];
  // Record which language live speech recognition is started in.
  await context.addInitScript(() => {
    const w = window as unknown as Record<string, unknown>;
    class FakeRecognition {
      lang = "";
      continuous = false;
      interimResults = false;
      onresult = null;
      onerror = null;
      onend = null;
      start() {
        w.__speechLang = this.lang;
      }
      stop() {}
    }
    w.webkitSpeechRecognition = FakeRecognition;
    w.SpeechRecognition = FakeRecognition;
  });
  const p = watchErrors(await context.newPage(), errors);
  await p.goto(APP);
  await p.getByRole("button", { name: "1", exact: true }).waitFor();
  check("English by default on an English phone", (await p.getByText("Enter your 4-digit crew PIN").count()) === 1);

  // Switch on the PIN screen.
  await p.getByRole("button", { name: "Español" }).click();
  check("PIN screen in Spanish", (await p.getByText("Ingrese su PIN de 4 dígitos").count()) === 1);
  check("Page language set for screen readers", (await p.evaluate(() => document.documentElement.lang)) === "es");

  // Server errors come back in Spanish.
  for (const d of "9999") await p.getByRole("button", { name: d, exact: true }).click();
  check("Wrong PIN error translated", await p.getByText("PIN incorrecto.").waitFor({ timeout: 5000 }).then(() => true, () => false));

  // The choice is remembered on the phone.
  await p.reload();
  check("Choice survives a reload", await p.getByText("Ingrese su PIN de 4 dígitos").waitFor({ timeout: 5000 }).then(() => true, () => false));

  // Consent notice in Spanish, accepted with its language.
  for (const d of "1234") await p.getByRole("button", { name: d, exact: true }).click();
  await p.getByTestId("recording-notice").waitFor();
  check(
    "Recording notice in Spanish",
    (await p.getByText(/Antes de su primera nota, Luis/).count()) === 1 && (await p.getByText(/pídale permiso primero/).count()) === 1,
  );
  await p.getByRole("button", { name: "Entiendo" }).click();
  await p.getByText("Hola, Luis").waitFor();
  const st = await fieldState(request);
  check("Acknowledgement records the language", st.ackCalls.at(-1)?.language === "es", JSON.stringify(st.ackCalls.at(-1)));

  // Recorder in Spanish, live transcript listens in Spanish.
  check(
    "Recorder in Spanish",
    (await p.getByText("Grabe una nota de voz desde la obra.").count()) === 1 &&
      (await p.getByText("¿Qué trabajo?").count()) === 1 &&
      (await p.getByRole("button", { name: "Empezar a grabar" }).count()) === 1,
  );
  await p.getByRole("button", { name: "Empezar a grabar" }).click();
  await p.waitForTimeout(800);
  check("Live speech recognition in Spanish (es-US)", (await p.evaluate(() => (window as unknown as { __speechLang: string }).__speechLang)) === "es-US");
  await p.getByRole("button", { name: "Detener la grabación" }).click();
  await p.getByText(/Audio adjunto \(\d+ KB/).waitFor();
  await p.locator("#transcript").fill("Hay una fuga en el valle norte");
  await p.getByRole("button", { name: "Enviar nota" }).click();
  check("Done screen in Spanish", await p.getByText("Enviada, Luis").waitFor({ timeout: 10_000 }).then(() => true, () => false));

  // Switch back mid-shift.
  await p.getByRole("button", { name: "Grabar otra" }).click();
  await p.getByRole("button", { name: "English" }).click();
  check("Switch back to English", (await p.getByText("Record a voice note from the job site.").count()) === 1);

  check("No uncaught page errors", errors.length === 0, errors.join(" | ").slice(0, 300));
});

test("a phone set to Spanish starts in Spanish", async ({ browser }) => {
  const ctx = await browser.newContext({ ...iPhone, locale: "es-MX" });
  const p = await ctx.newPage();
  await p.goto(APP);
  check("Spanish phone: Spanish PIN screen", await p.getByText("Ingrese su PIN de 4 dígitos").waitFor({ timeout: 5000 }).then(() => true, () => false));
  await p.getByText("Revisar el teléfono").click();
  await p.getByTestId("phone-check").locator("li").first().waitFor();
  check("Phone check in Spanish", (await p.getByText(/Navegador:/).count()) === 1);
  await ctx.close();
});
