import { execFile } from "node:child_process";
import { fileURLToPath } from "node:url";
import { defineConfig, type Plugin, type ViteDevServer } from "vite";

const REPO = fileURLToPath(new URL("../../", import.meta.url));
const ASSETS_SRC = fileURLToPath(new URL("../../assets/src/", import.meta.url));

/** Roda `npm run build:catalog` na raiz. Devolve a saída de erro, ou null se passou. */
function buildCatalog(): Promise<string | null> {
  return new Promise((resolve) => {
    execFile("npm", ["run", "--silent", "build:catalog"], { cwd: REPO }, (err, stdout, stderr) => {
      resolve(err ? (stderr || stdout || String(err)).trim() : null);
    });
  });
}

/** Gera o catálogo ao iniciar e de novo a cada mudança em assets/src (só no dev). */
function catalogPlugin(): Plugin {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return {
    name: "palito-catalog",
    async buildStart() {
      const err = await buildCatalog();
      if (err) this.error(err);
    },
    configureServer(server: ViteDevServer) {
      server.watcher.add(ASSETS_SRC);
      server.watcher.on("all", (_event, file) => {
        if (!file.startsWith(ASSETS_SRC)) return;
        clearTimeout(timer);
        timer = setTimeout(async () => {
          const err = await buildCatalog();
          if (err) {
            server.config.logger.error(err);
            server.ws.send({ type: "error", err: { message: err, stack: "" } });
          } else {
            server.config.logger.info("palito: catálogo reconstruído", { timestamp: true });
          }
        }, 150);
      });
    },
  };
}

export default defineConfig({
  base: "./",
  plugins: [catalogPlugin()],
  server: { port: 5173, strictPort: true, fs: { allow: [REPO] } },
  preview: { port: 4173, strictPort: true },
  build: { outDir: "dist", emptyOutDir: true },
});
