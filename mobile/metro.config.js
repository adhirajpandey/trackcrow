const path = require('node:path');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
// Bundle the same debit templates used by the server.
config.watchFolders.push(path.resolve(__dirname, '../src/common'));
module.exports = config;
