const fs = require('fs');
const path = require('path');

const cmakePath = path.join(
  __dirname,
  '..',
  'node_modules',
  'react-native-reanimated',
  'android',
  'CMakeLists.txt'
);

if (!fs.existsSync(cmakePath)) {
  console.log('[patch-reanimated-cmake] CMakeLists.txt not found, skipping.');
  process.exit(0);
}

let content = fs.readFileSync(cmakePath, 'utf8');
const directive = 'set(CMAKE_OBJECT_PATH_MAX 220 CACHE STRING "Limit object path length on Windows" FORCE)';

content = content.replace(/^set\(CMAKE_OBJECT_PATH_MAX[^\r\n]*\)\r?\n?/gm, '');

const updated = `${directive}\n${content}`;
fs.writeFileSync(cmakePath, updated, 'utf8');
console.log('[patch-reanimated-cmake] Forced CMAKE_OBJECT_PATH_MAX=128 in CMakeLists.txt.');
