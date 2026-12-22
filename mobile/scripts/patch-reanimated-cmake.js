const fs = require('fs');
const path = require('path');

const TARGET_MAX_PATH = 128;
const DIRECTIVE = `set(CMAKE_OBJECT_PATH_MAX ${TARGET_MAX_PATH} CACHE STRING "Limit object path length on Windows" FORCE)`;

const TARGETS = [
  ['react-native-reanimated', 'android', 'CMakeLists.txt'],
  ['react-native-worklets', 'android', 'CMakeLists.txt'],
  ['react-native-skia', 'android', 'CMakeLists.txt'],
];

for (const segments of TARGETS) {
  const pkgName = segments[0];
  const cmakePath = path.join(__dirname, '..', 'node_modules', ...segments);

  if (!fs.existsSync(cmakePath)) {
    console.log(`[patch-cmake] ${pkgName} CMakeLists.txt not found, skipping.`);
    continue;
  }

  let content = fs.readFileSync(cmakePath, 'utf8');
  content = content.replace(/^set\(CMAKE_OBJECT_PATH_MAX[^\r\n]*\)\r?\n?/gm, '');

  const updated = `${DIRECTIVE}\n${content}`;
  fs.writeFileSync(cmakePath, updated, 'utf8');
  console.log(`[patch-cmake] Forced CMAKE_OBJECT_PATH_MAX=${TARGET_MAX_PATH} in ${pkgName}/android/CMakeLists.txt.`);
}
