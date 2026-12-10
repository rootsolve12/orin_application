const app = require('./app');
const { useLocalFirebase } = require('./lib/localFirebase');
const { startActivityNotices } = require('./lib/resultNotices');
const { startPushWorker } = require('./lib/pushWorker');
const local = useLocalFirebase();
if (process.env.ORIN_LOCAL_EMULATORS === 'true' && !local) {
  throw new Error('Local ORIN requires the loopback Auth, Firestore and Storage emulators for demo-orin.');
}
const stopPush = startPushWorker();
const stopActivityNotices = startActivityNotices();
const port = process.env.PORT || 5000;
const server = app.listen(port, local ? '127.0.0.1' : undefined, () => console.log(`ORIN API listening on port ${port}`));

for (const signal of ['SIGTERM', 'SIGINT']) {
  process.once(signal, () => {
    void stopPush();
    void stopActivityNotices();
    server.close(error => { if (error) process.exitCode = 1; });
  });
}
