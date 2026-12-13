import { cp, mkdir } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const dist = join(root, "dist");
await mkdir(dist, { recursive: true });
await cp(join(root, "src", "index.html"), join(dist, "index.html"));
await cp(join(root, "src", "style.css"), join(dist, "style.css"));
console.log("Frontend compilé dans dist/");
