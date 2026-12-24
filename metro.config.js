const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// Metro's package-exports resolution can select the Node.js "ws" entry
// from Supabase Realtime, which imports Node's stream module.
// Restore React Native/browser field resolution for Expo native bundles.
config.resolver.unstable_enablePackageExports = false;

module.exports = config;
