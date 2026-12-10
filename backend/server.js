const app = require('./app');
const { startResultNotices } = require('./lib/resultNotices');
const { startPushWorker } = require('./lib/pushWorker');
const stopPush = startPushWorker();
const stopResultNotices = startResultNotices();
const port = process.env.PORT || 5000;
const server = app.listen(port, () => console.log(`ORIN API listening on port ${port}`));

for (const signal of ['SIGTERM', 'SIGINT']) {
  process.once(signal, () => {
    void stopPush();
    void stopResultNotices();
    server.close(error => { if (error) process.exitCode = 1; });
  });
}
