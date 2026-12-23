/**
 * @file metro.config.js
 * @description Metro bundler configuration wrapped with NativeWind v4 CSS support.
 */
const { getDefaultConfig } = require('expo/metro-config');
const { withNativeWind } = require('nativewind/metro');

const config = getDefaultConfig(__dirname);

module.exports = withNativeWind(config, { input: './global.css' });
