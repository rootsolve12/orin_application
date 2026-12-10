const app = require('./app');
const { startActivityNotices } = require('./lib/resultNotices');
const { startPushWorker } = require('./lib/pushWorker');
const stopPush = startPushWorker();
const stopActivityNotices = startActivityNotices();
const port = process.env.PORT || 5000;
const server = app.listen(port, () => console.log(`ORIN API listening on port ${port}`));

for (const signal of ['SIGTERM', 'SIGINT']) {
  process.once(signal, () => {
    void stopPush();
    void stopActivityNotices();
    server.close(error => { if (error) process.exitCode = 1; });
  });
}
