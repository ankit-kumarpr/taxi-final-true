const http = require("http");

http
  .get("http://localhost:3000/", (res) => {
    let d = "";
    res.on("data", (c) => (d += c));
    res.on("end", () => {
      const css = [...d.matchAll(/\/_next\/[^"']+\.css/g)].map((m) => m[0]);
      console.log("css", css.slice(0, 10));
      console.log("dark count", (d.match(/#0a0a0b/g) || []).length);
      console.log("light count", (d.match(/#f4f7fb/g) || []).length);
      const idx = d.indexOf("#0a0a0b");
      if (idx >= 0) console.log("dark ctx:", d.slice(Math.max(0, idx - 100), idx + 100));
      const idx2 = d.indexOf("#f4f7fb");
      if (idx2 >= 0) console.log("light ctx:", d.slice(Math.max(0, idx2 - 100), idx2 + 100));

      const firstCss = css[0];
      if (!firstCss) return;
      http
        .get("http://localhost:3000" + firstCss, (r2) => {
          let c2 = "";
          r2.on("data", (x) => (c2 += x));
          r2.on("end", () => {
            console.log("css file len", c2.length);
            console.log("css dark", (c2.match(/#0a0a0b/g) || []).length);
            console.log("css light", (c2.match(/#f4f7fb/gi) || []).length);
            console.log("css --bg-main", (c2.match(/--bg-main:[^;]+/g) || []).slice(0, 5));
            console.log(
              "css .bg-bg-main",
              (c2.match(/\.bg-bg-main\{[^}]+\}/g) || []).slice(0, 3)
            );
          });
        })
        .on("error", console.error);
    });
  })
  .on("error", console.error);
