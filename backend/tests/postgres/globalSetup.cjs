const fs = require('fs');
const path = require('path');

const LOCK_PATH = path.join(__dirname, '.pg-test.lock');

function processExists(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error && error.code !== 'ESRCH';
  }
}

module.exports = async function globalSetup() {
  if (fs.existsSync(LOCK_PATH)) {
    const raw = fs.readFileSync(LOCK_PATH, 'utf8').trim();
    const pid = Number(raw);
    if (Number.isFinite(pid) && pid > 0 && processExists(pid) && pid !== process.pid) {
      throw new Error(
        `Postgres tests already running (pid ${pid}). Stop the other runner before starting another suite against eventhub_test.`
      );
    }
  }

  fs.writeFileSync(LOCK_PATH, `${process.pid}\n`, 'utf8');
};
