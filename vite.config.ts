import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";

const token =
  process.env.TMDB_ACCESS_TOKEN ??
  (() => {
    try {
      return readFileSync(new URL("./.env", import.meta.url), "utf8")
        .split("\n")
        .find((l) => l.startsWith("TMDB_ACCESS_TOKEN="))
        ?.split("=")
        .slice(1)
        .join("=")
        .trim();
    } catch {
      return "";
    }
  })();

const hash = (() => {
  try {
    return execSync("git rev-parse --short HEAD").toString().trim();
  } catch {
    return "dev";
  }
})();

export default defineConfig({
  base: "./",
  plugins: [react(), tailwindcss()],
  define: {
    __TMDB_TOKEN_DEFAULT__: JSON.stringify(token ?? ""),
    __APP_VERSION__: JSON.stringify(process.env.npm_package_version ?? "3.0.0"),
    __GIT_HASH__: JSON.stringify(hash),
  },
  build: {
    outDir: "dist",
    rollupOptions: {
      input: {
        main: new URL("./index.html", import.meta.url).pathname,
        popout: new URL("./popout.html", import.meta.url).pathname,
      },
    },
  },
  server: { port: 5183, strictPort: true },
});
