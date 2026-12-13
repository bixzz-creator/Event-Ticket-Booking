const fs = require('fs');
const path = require('path');

const LOCK_PATH = path.join(__dirname, '.pg-test.lock');

module.exports = async function globalTeardown() {
  try {
    if (!fs.existsSync(LOCK_PATH)) {
      return;
    }
    const raw = fs.readFileSync(LOCK_PATH, 'utf8').trim();
    if (raw === String(process.pid)) {
      fs.unlinkSync(LOCK_PATH);
    }
  } catch {
    // Best-effort unlock.
  }
};
