import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";

function analyzeApi(): Plugin {
  return {
    name: "web-perf-analyze",
    configureServer(server) {
      server.middlewares.use("/api/analyze", (req, res, next) => {
        void (async () => {
          const mod = (await server.ssrLoadModule("/src/api.ts")) as {
            handleAnalyze: (request: typeof req, response: typeof res) => Promise<void>;
          };
          await mod.handleAnalyze(req, res);
        })().catch(next);
      });
    },
    configurePreviewServer(server) {
      server.middlewares.use("/api/analyze", (req, res, next) => {
        void (async () => {
          const { handleAnalyze } = await import("./src/api.ts");
          await handleAnalyze(req, res);
        })().catch(next);
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), analyzeApi()],
  server: {
    host: "127.0.0.1",
    port: 5173,
    strictPort: true,
    watch: { ignored: ["**/reports/**"] },
  },
});
