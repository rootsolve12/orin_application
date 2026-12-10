const app = require('./app');
const { startPushWorker } = require('./lib/pushWorker');
const stopPush = startPushWorker();
const port = process.env.PORT || 5000;
const server = app.listen(port, () => console.log(`ORIN API listening on port ${port}`));

for (const signal of ['SIGTERM', 'SIGINT']) {
  process.once(signal, () => {
    void stopPush();
    server.close(error => { if (error) process.exitCode = 1; });
  });
}
