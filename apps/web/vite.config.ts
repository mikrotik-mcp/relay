import { readFileSync, readdirSync } from "node:fs";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
export default defineConfig({
  // Fonts must be loaded from our origin under the portal CSP.
  build: {
    assetsInlineLimit(file) {
      if (/\.(woff2?|ttf)$/i.test(file)) return false;
    },
  },
  plugins: [
    react(),
    tailwindcss(),
    {
      name: "relay-component-notices",
      apply: "build",
      generateBundle() {
        const root = "src/components";
        const notices = readdirSync(root, { recursive: true, encoding: "utf8" })
          .filter((path) =>
            /(^|\/)(LICENSE|NOTICE|THIRD_PARTY_NOTICES)(\.md)?$/.test(path),
          )
          .sort()
          .map(
            (path) => path + "\n\n" + readFileSync(root + "/" + path, "utf8"),
          );
        this.emitFile({
          type: "asset",
          fileName: "component-notices.txt",
          source: notices.join("\n\n"),
        });
      },
    },
  ],
  resolve: { alias: { "@": process.cwd() + "/src" } },
});
