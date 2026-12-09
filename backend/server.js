const app = require('./app');
const port = process.env.PORT || 5000;
const server = app.listen(port, () => console.log(`ORIN API listening on port ${port}`));

for (const signal of ['SIGTERM', 'SIGINT']) {
  process.once(signal, () => {
    server.close(error => { if (error) process.exitCode = 1; });
  });
}
