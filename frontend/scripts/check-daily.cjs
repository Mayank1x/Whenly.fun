// Run from frontend after npm run build with NODE_ENV=production. All game traffic is mocked.
const assert = require("node:assert/strict"),
  app = require("next")({ dev: false });
async function run(host) {
  const b = await require("playwright-core").chromium.launch({
    channel: process.env.BROWSER_CHANNEL || "msedge",
  });
  try {
    const page = await b.newPage();
    page.setDefaultTimeout(10000);
    await page.setViewportSize({ width: 360, height: 800 });
    let n = 0;
    const errors = [];
    page.on(
      "pageerror",
      (e) => console.log(e.message) || errors.push(e.message),
    );
    page.on("console", (m) => {
      if (/content security policy|refused to frame/i.test(m.text()))
        errors.push(m.text().slice(0, 250));
    });
    await page.route("https://www.googletagmanager.com/**", (r) => {
      return r.fulfill({ body: "", contentType: "application/javascript" });
    });
    let daily = 0,
      challenges = 0;
    const game = {
      id: "123",
      date: new Date().toISOString().slice(0, 10),
      number: 1,
      mode: "daily",
      low: 1900,
      high: 2026,
      clues: [{ category: 2, text: "Sample clue" }],
      guesses: [],
      score: 0,
      remaining: 4500,
      max: 5,
      ladder: {
        stage: 1,
        cleared: [],
        categories: [2, 3, 4, 5],
        available: 1000,
        guesses: 0,
        clues: 1,
      },
      profile: { name: "Guest", verified: false, google: true },
    };
    const signals = [];
    await page.route("**/api/**", async (r) => {
      const q = r.request().url();
      if (q.endsWith("/clock")) {
        signals.push(r.request().postDataJSON().paused);
        return r.fulfill({ status: 204 });
      }
      if (q.endsWith("/daily")) {
        daily++;
        return r.fulfill({ json: game });
      }
      if (q.endsWith("/challenge")) {
        challenges++;
        return r.fulfill({ json: { token: "abc" } });
      }
      if (q.endsWith("/guess")) {
        n++;
        await new Promise((r) => setTimeout(r, 650));
        return r.fulfill({
          json:
            n % 2
              ? {
                  ...game,
                  timing: true,
                  guesses: [{ hint: "Later", year: 2002 }],
                  low: 2003,
                }
              : {
                  ...game,
                  score: 2900,
                  memory: { year: 2003, text: "A memorable event." },
                  guesses: [{ year: 2003, hint: "Correct" }],
                  ladder: {
                    ...game.ladder,
                    stage: 3,
                    cleared: [1000, 1000, 900],
                    guesses: 4,
                    clues: 3,
                  },
                  result: {
                    title: "Perfect",
                    year: 2003,
                    duration: 1941200,
                    streak: 3,
                    week: [{ day: game.date, score: 2900 }],
                  },
                },
        });
      }
      return r.fulfill({ json: game.profile });
    });
    for (const theme of ["light", "dark"]) {
      await page.addInitScript((t) => (localStorage.theme = t), theme);
      await page.goto(host + "/");
      assert.equal(
        await page.locator("html").getAttribute("data-theme"),
        theme,
      );
      const btn = page.locator(".guess button");
      await btn.waitFor();
      await page.evaluate(() => document.fonts.ready);
      signals.length = 0;
      await page.locator(".entry input").fill("2002");
      const pos = () =>
        btn.evaluate((b) => b.getBoundingClientRect().top + scrollY);
      const y = await pos();
      await btn.click();
      await btn.evaluate((b) => b.click());
      await page.waitForTimeout(80);
      const yy = await pos();
      assert.deepEqual(
        await btn.evaluate((b) => [
          getComputedStyle(b).opacity,
          b.disabled,
          b.getAttribute("aria-busy"),
        ]),
        ["1", true, "true"],
      );
      assert.ok(Math.abs(yy - y) < 2);
      await page.getByText("Later", { exact: true }).waitFor();
      assert.ok(n % 2);
      assert.deepEqual(signals, []);
      for (const hidden of [true, false]) {
        const reply = page.waitForResponse((r) => r.url().endsWith("/clock"));
        await page.evaluate((value) => {
          Object.defineProperty(document, "hidden", {
            value,
            configurable: true,
          });
          document.dispatchEvent(new Event("visibilitychange"));
        }, hidden);
        await reply;
      }
      assert.deepEqual(signals, [true, false]);
      await page.locator(".entry input").fill("2003");
      await btn.click();
      await page.getByText("A memorable event.").waitFor();
      await page.getByText("32m 21s", { exact: true }).waitFor();
      await page.getByText("Share result", { exact: true }).click();
      await page.locator("dialog .card-preview").waitFor();
      const text = new URL(
        await page.locator('dialog a[href*="wa.me"]').getAttribute("href"),
      ).searchParams.get("text");
      assert.ok(
        !text.includes("A memorable event.") &&
          !text.includes("2003") &&
          text.includes("Hard  900"),
      );
      assert.equal(challenges, 0);
      assert.equal(await page.locator("progress").getAttribute("max"), "7");
    }
    assert.equal(n, 4);
    assert.equal(daily, 2);
    if (process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID) {
      await page.goto(host + "/categories/sports?private=123#secret");
      const tracker = page.frameLocator("#traffic-frame");
      await tracker.locator("body").waitFor({ state: "attached" });
      const read = () =>
        tracker.locator("body").evaluate(() => ({
          url: location.href,
          commands: window.dataLayer.map((x) => Array.from(x)),
        }));
      const initial = await read();
      assert.equal(initial.url, host + "/categories");
      const config = initial.commands.filter(([name]) => name === "config");
      assert.equal(config.length, 1);
      assert.equal(config[0][2].page_location, host + "/categories");
      assert.equal(
        initial.commands.filter(([, kind]) => kind === "page_view").length,
        0,
      );
      assert.ok(!JSON.stringify(initial).includes("sports"));
      await page.waitForTimeout(1300);
      await page.evaluate(() => window.dispatchEvent(new Event("blur")));
      const focus = (await read()).commands.filter(
        ([, kind]) => kind === "focused_time",
      );
      assert.ok(focus.at(-1)?.[2].value >= 1);
      await page.evaluate(() =>
        localStorage.setItem("whenly-ga-consent", "no"),
      );
      await page.goto(host + "/how-to-play");
      await page.waitForTimeout(500);
      assert.equal(await page.locator("#traffic-frame").count(), 0);
    }
    assert.deepEqual(errors, []);
  } finally {
    await b.close();
  }
}
app.prepare().then(() => {
  let s = require("http").createServer(app.getRequestHandler());
  s.listen(0, "127.0.0.1", () =>
    run("http://127.0.0.1:" + s.address().port)
      .then(() => process.exit(0))
      .catch((e) => {
        console.log(e);
        process.exit(1);
      }),
  );
});
