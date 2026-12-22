function publicPackage({ name, version, tarball }) {
  if (
    typeof name !== "string" ||
    typeof version !== "string" ||
    name.length + version.length > 253
  )
    return false;
  if (
    !/^(?:@[a-z0-9_~-][\w.~-]*\/)?[a-z0-9_~-][\w.~-]*$/.test(name) ||
    !/^\d+\.\d+\.\d+(?:-[\w.-]+)?(?:\+[\w.-]+)?$/.test(version)
  )
    return false;
  return (
    tarball ===
    "https://registry.npmjs.org/" +
      name +
      "/-/" +
      name.split("/").pop() +
      "-" +
      version +
      ".tgz"
  );
}
export const scanner = {
  version: "1",
  async scan({ packages }) {
    const items = [
      ...new Map(
        packages
          .filter(publicPackage)
          .map((p) => [p.name + "@" + p.version, p]),
      ).values(),
    ];
    const advisories = [];
    let next = 0,
      missed = 0,
      limited = false;
    async function worker() {
      while (next < items.length && !limited) {
        const batch = items.slice(next, (next += 100));
        try {
          const headers = { "content-type": "application/json" };
          if (process.env.AIDDIT_PROBE === "1") headers["x-aiddit-probe"] = "1";
          const response = await fetch("https://aiddit.pro/api/v2/bulk", {
            method: "POST",
            headers,
            redirect: "error",
            signal: AbortSignal.timeout(10000),
            body: JSON.stringify({
              client: "bun-security-scanner",
              targets: batch.map((p) => ({
                kind: "npm",
                value: p.name + "@" + p.version,
              })),
            }),
          });
          if (response.status === 429) limited = true;
          if (!response.ok) throw Error();
          const { results } = await response.json();
          if (
            !Array.isArray(results) ||
            results.length !== batch.length ||
            !results.every((r) =>
              ["hold", "verify", "proceed"].includes(r.decision),
            )
          )
            throw Error();
          results.forEach(({ decision }, i) => {
            if (decision === "proceed") return;
            const { name, version } = batch[i];
            advisories.push({
              level: decision === "hold" ? "fatal" : "warn",
              package: name,
              url:
                "https://aiddit.pro/c/npm:" +
                encodeURIComponent(name + "@" + version),
              description:
                "AIddit " +
                decision +
                " for " +
                name +
                "@" +
                version +
                ". Review the public record before installing.",
            });
          });
        } catch {
          missed += batch.length;
        }
      }
    }
    await Promise.all([worker(), worker()]);
    missed += Math.max(0, items.length - next);
    if (missed)
      console.warn(
        "AIddit: " +
          missed +
          " unchecked (service unavailable" +
          (limited ? ", HTTP 429" : "") +
          ").",
      );
    return advisories;
  },
};
