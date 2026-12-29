import { defineConfig, type Plugin } from "vite";
import tailwindcss from "@tailwindcss/vite";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { dashboardRoutes } from "./src/dashboardRoutes";

function dashboardEntryPages(): Plugin {
  let output: string;
  let relativeBase: boolean;
  return {
    name: "dashboard-entry-pages",
    apply: "build",
    configResolved(config) {
      output = resolve(config.root, config.build.outDir);
      relativeBase = config.base === "./" || config.base === "";
    },
    closeBundle() {
      const html = readFileSync(resolve(output, "index.html"), "utf8");
      for (const slug of [...Object.values(dashboardRoutes),"ai-model-benchmark"]) {
        const directory = resolve(output, slug);
        mkdirSync(directory, { recursive: true });
        writeFileSync(resolve(directory, "index.html"),
          relativeBase ? html.replaceAll('="./', '="../') : html);
      }
    },
  };
}
export default defineConfig({ base: "/psyche-monitoring/", plugins: [tailwindcss(), dashboardEntryPages()] });
