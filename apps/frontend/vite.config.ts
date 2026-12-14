import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "path";
import { updateRecovery } from "./config/update-recovery";
// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react(), updateRecovery()],
  resolve: {
    alias: [
      {
        find: /^@shared\/types$/,
        replacement: path.resolve(
          __dirname,
          "../../packages/types/src/index.ts",
        ),
      },
      { find: "@", replacement: path.resolve(__dirname, "src") },
    ],
  },
});
