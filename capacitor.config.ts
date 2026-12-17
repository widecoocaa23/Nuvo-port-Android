import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "quest.nuvo.Nuvo",
  appName: "Nuvo",
  webDir: "dist",
  server: {
    androidScheme: "https",
  },
  plugins: {
    CapacitorHttp: {
      enabled: true,
    },
  },
};

export default config;
