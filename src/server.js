const http = require('http');
const app = require('./app');
const connectDB = require('./config/db');
const { port } = require('./config');
const realtime = require('./realtime');

async function start() {
  await connectDB();
  const server = http.createServer(app);
  realtime.initialise(server);
  server.listen(port, () => {
    console.log(`[${new Date().toLocaleString('en-GB', { timeZone: 'Europe/London' })}] Quiz app listening on http://localhost:${port}`);
  });
}

start().catch((err) => {
  console.error('Failed to start server:', err.message);
  process.exit(1);
});