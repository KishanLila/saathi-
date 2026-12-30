import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "app.lumen.assistant",
  appName: "Saathi",
  webDir: "dist",
  server: {
    androidScheme: "https",
  },
};

export default config;
