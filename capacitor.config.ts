import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'io.github.hokanco.brandmap',
  appName: 'BrandMap',
  webDir: 'dist',
  android: {
    allowMixedContent: false,
  },
  plugins: {
    AdMob: {
      // AndroidManifest.xml の com.google.android.gms.ads.APPLICATION_ID と一致させています
      testingDevices: [],
    },
  },
};

export default config;
