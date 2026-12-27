const assert = require("node:assert/strict"),
  app = require("next")({ dev: false });
async function run(host) {
  const b = await require("playwright-core").chromium.launch({
    channel: "msedge",
  });
  try {
    const page = await b.newPage();
    page.setDefaultTimeout(10000);
    const errors = [];
    let tags = 0;
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => {
      if (/content security policy|refused to frame/i.test(m.text()))
        errors.push(m.text().slice(0, 250));
    });
    await page.route("https://www.googletagmanager.com/**", (r) => {
      tags++;
      return r.fulfill({ body: "", contentType: "application/javascript" });
    });
    let status = 401;
    const now = new Date().toISOString();
    const data = {
      asOf: now,
      playersAsOf: now,
      days: Array.from({ length: 30 }, (_, i) => ({
        day: new Date(Date.now() - (29 - i) * 86400000)
          .toISOString()
          .slice(0, 10),
        views: 1000000 + i,
        players: 100 + i,
        starters: 100,
        returning: 5,
        solved: 54,
        seconds: 8000000,
      })),
      minutes: Array.from({ length: 30 }, (_, i) => ({
        at: new Date(Date.now() - (30 - i) * 60000).toISOString(),
        seconds: 60,
      })),
    };
    await page.route("**/api/**", (r) =>
      r.request().url().endsWith("/insights")
        ? r.fulfill({
            status,
            json: status === 200 ? data : { detail: "test" },
          })
        : r.fulfill({
            json: { name: "Tester", google: true, verified: status !== 401 },
          }),
    );
    for (status of [401, 403, 200]) {
      await page.goto(host + "/insights");
      assert.match(
        await page.locator('meta[name="robots"]').getAttribute("content"),
        /noindex/,
      );
      if (status === 401) {
        await page.getByText("Continue with Google").waitFor();
        continue;
      }
      if (status === 403) {
        await page.getByText(/doesn.t have owner access/).waitFor();
        continue;
      }
      await page.getByText("1,000,029", { exact: true }).first().waitFor();
      await page.getByText("30 days", { exact: true }).click();
      await page.locator("select").selectOption("players");
      await page.getByText("Daily breakdown").click();
      assert.equal(await page.locator("tbody tr").count(), 30);
      await page.getByText("54%", { exact: true }).waitFor();
      for (const width of [360, 390, 1280]) {
        await page.setViewportSize({ width, height: 830 });
        console.log(
          width,
          await page.evaluate(() => document.documentElement.scrollWidth),
        );
        assert(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
        );
      }
    }
    assert.equal(tags, 0);
    assert.deepEqual(errors, []);
    console.log("Dashboard checks passed");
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
