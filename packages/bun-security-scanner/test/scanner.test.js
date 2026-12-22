import { test, expect } from "bun:test";
import { scanner } from "../src/index.js";
import {
  mkdtempSync,
  writeFileSync,
  existsSync,
  rmSync,
  mkdirSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { pathToFileURL } from "node:url";
function pkg(name) {
  return {
    name,
    version: "1.0.0",
    tarball:
      "https://registry.npmjs.org/" +
      name +
      "/-/" +
      name.split("/").pop() +
      "-1.0.0.tgz",
  };
}
test("100 + 100 + 1, private sources excluded, two workers, outages", async () => {
  const old = global.fetch,
    warn = console.warn,
    sizes = [],
    messages = [];
  let active = 0,
    max = 0;
  const packages = Array.from({ length: 201 }, (_, i) => pkg("a" + i));
  packages.push(
    pkg("a0"),
    { ...pkg("hidden"), tarball: "https://internal.local/a.tgz" },
    { ...pkg("hidden"), tarball: pkg("hidden").tarball + "?key=x" },
  );
  try {
    console.warn = (s) => messages.push(s);
    global.fetch = async (_, o) => {
      const { targets } = JSON.parse(o.body);
      sizes.push(targets.length);
      max = Math.max(max, ++active);
      await Bun.sleep(2);
      active--;
      return Response.json({
        results: targets.map(({ value }) => ({
          decision: value.startsWith("a0@") ? "verify" : "proceed",
        })),
      });
    };
    const result = await scanner.scan({ packages });
    expect(result.map((a) => a.level)).toEqual(["warn"]);
    expect(sizes).toEqual([100, 100, 1]);
    expect(max).toBe(2);
    global.fetch = async () => new Response("", { status: 429 });
    expect(await scanner.scan({ packages })).toEqual([]);
    expect(messages.length).toBe(1);
    expect(messages[0]).toContain("201 unchecked");
  } finally {
    global.fetch = old;
    console.warn = warn;
  }
});
for (const decision of ["hold", "proceed"])
  test(
    "real bun install, simulated " +
      decision +
      " on harmless transitive dependency",
    () => {
      const cwd = mkdtempSync(tmpdir() + "/bun-guard-");
      try {
        mkdirSync(cwd + "/home");
        writeFileSync(
          cwd + "/package.json",
          JSON.stringify({ dependencies: { "is-odd": "3.0.1" } }),
        );
        writeFileSync(
          cwd + "/bunfig.toml",
          '[install.security]\nscanner = "./fixture.js"\n',
        );
        writeFileSync(
          cwd + "/fixture.js",
          `
 import {scanner} from ${JSON.stringify(pathToFileURL(import.meta.dir + "/../src/index.js").href)}
 export {scanner}
 globalThis.fetch=async(url,o)=>{
 const {targets}=JSON.parse(o.body)
 if(o.headers['x-aiddit-probe']!=='1')throw Error()
 console.log('Fixture '+targets.map(t=>t.value).join(','))
 return Response.json({results:targets.map(t=>({decision:t.value==='is-number@6.0.0'?'${decision}':'proceed'}))})
 }`,
        );
        const r = Bun.spawnSync(
          [process.execPath, "install", "--ignore-scripts"],
          {
            cwd,
            env: {
              PATH: process.env.PATH,
              HOME: cwd + "/home",
              BUN_INSTALL_CACHE_DIR: cwd + "/cache",
              AIDDIT_PROBE: "1",
              CI: "1",
            },
            stdout: "pipe",
            stderr: "pipe",
          },
        );
        const out = r.stdout.toString() + r.stderr.toString();
        console.log(out);
        expect(out).toContain("is-number@6.0.0");
        expect(out).toContain("is-odd@3.0.1");
        expect(r.exitCode === 0).toBe(decision === "proceed");
        if (decision === "hold") expect(out).toContain("AIddit hold");
        expect(existsSync(cwd + "/node_modules/is-odd/package.json")).toBe(
          decision === "proceed",
        );
      } finally {
        rmSync(cwd, { recursive: true, force: true });
      }
    },
    30000,
  );
