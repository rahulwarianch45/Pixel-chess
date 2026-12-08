/**
 * Capacitor configuration for packaging Aetheria Gambit as a native Android APK.
 *
 * Local build commands:
 *   npm run build
 *   npm install @capacitor/core @capacitor/cli @capacitor/android
 *   npx cap add android
 *   npx cap sync android
 *   npx cap open android
 */
const capacitorConfig = {
  appId: 'com.aetheriagambit.chess',
  appName: 'Aetheria Gambit',
  webDir: 'dist',
  backgroundColor: '#110d1b',
  server: {
    androidScheme: 'https',
    cleartext: false,
  },
  android: {
    backgroundColor: '#110d1b',
    allowMixedContent: false,
    captureInput: true,
    webContentsDebuggingEnabled: false,
  },
};

export default capacitorConfig;
