const { execFileSync } = require('node:child_process');

if (process.platform === 'darwin') {
  execFileSync('/usr/bin/xcrun', [
    'swiftc', '-target', 'arm64-apple-macosx26.0', '-O', '-parse-as-library',
    'AppleAssessment.swift', '-o', 'apple-assessment',
  ], { cwd: __dirname, stdio: 'inherit' });
}
