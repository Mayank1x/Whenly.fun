import assert from "node:assert/strict";
import sharp from "sharp";
async function audit(host) {
  const get = async (path) => {
    let r = await fetch(host + path, { signal: AbortSignal.timeout(12000) });
    assert.equal(r.status, 200, path);
    return r;
  };
  const urls = [
    ...(await (await get("/sitemap.xml")).text()).matchAll(
      /<loc>(.*?)<\/loc>/g,
    ),
  ].map((m) => new URL(m[1]));
  assert.equal(urls.length, 17);
  assert(!urls.some((u) => /^\/(archive|history)(\/|$)/.test(u.pathname)));
  for (const path of [
    "/archive",
    "/history",
    "/history/2008",
    "/history/guides/voyager",
  ]) {
    assert.equal((await fetch(host + path)).status, 404, path);
  }
  let images = new Set(),
    titles = new Set();
  for (let i = 0; i < urls.length; i += 5)
    await Promise.all(
      urls.slice(i, i + 5).map(async (url) => {
        const html = await (await get(url.pathname)).text();
        const title = html.match(/<title>(.*?)<\/title>/)?.[1];
        assert.ok(title?.includes("Whenly"));
        if (url.pathname === "/") {
          assert.match(title, /Whenly.*Guess the Year Game/i);
          for (const category of urls.filter((u) =>
            u.pathname.startsWith("/categories/"),
          ))
            assert(html.includes('href="' + category.pathname + '"'));
          const schema = JSON.parse(
            html.match(
              /<script type="application\/ld\+json">([^<]*)<\/script>/,
            )[1],
          );
          assert(
            schema["@graph"].some(
              (x) => x["@type"] === "VideoGame" && x.name === "Whenly",
            ),
          );
        }
        titles.add(title);
        assert.equal(
          new URL(html.match(/rel="canonical" href="([^"]+)/)[1]).href,
          url.href,
        );
        assert.ok(!html.includes('content="noindex'));
        assert.ok(html.includes("/favicon.png"));
        let img = html.match(/property="og:image" content="([^"]+)/)?.[1];
        assert.ok(img, url.pathname);
        images.add(new URL(img).pathname);
        if (url.pathname.startsWith("/categories/"))
          assert.ok(img.includes("/preview/"), img);
      }),
    );
  console.log(titles.size, "titles", images.size, "previews");
  assert.equal(titles.size, 17);
  assert.equal(images.size, 9);
  for (const p of [...images, "/favicon.png", "/apple-touch-icon.png"]) {
    const r = await get(p);
    let b = Buffer.from(await r.arrayBuffer());
    let m = await sharp(b).metadata();
    assert.equal(
      m.width,
      p.includes("favicon") ? 96 : p.includes("apple-touch") ? 180 : 1200,
      p,
    );
  }
  await get("/favicon.ico");
  console.log("images passed");
}
await audit(new URL(process.argv[2] || "https://www.whenly.fun").origin);
