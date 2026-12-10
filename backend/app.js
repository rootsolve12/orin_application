const express = require('express');
const cors = require('cors');
const dotenv = require('dotenv');
const rateLimit = require('express-rate-limit');
const helmet = require('helmet');
const compression = require('compression');
const { requestLogger } = require('./middleware/logger');

dotenv.config();

const app = express();
app.disable('x-powered-by');
app.use(helmet());
app.use(compression());

const allowedOrigins = new Set([
  'https://orinacad.vercel.app',
  ...(process.env.NODE_ENV === 'production' ? [] : [
    'http://localhost:3000',
    'http://localhost:5173',
    'http://127.0.0.1:5173',
    'http://127.0.0.1:3010',
    'http://localhost:5000'
  ]),
  ...(process.env.CORS_ALLOWED_ORIGINS ?? '').split(',').map(origin => origin.trim()).filter(Boolean),
]);

app.use(cors({
  origin: (origin, callback) => callback(null, origin ? allowedOrigins.has(origin) : false),
  methods: ['GET', 'POST', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Firebase-AppCheck'],
  maxAge: 86400,
}));
app.use(express.json({ limit: '64kb' }));
app.use(requestLogger);
app.use(rateLimit({ windowMs: 15 * 60 * 1000, limit: 1000, standardHeaders: true, legacyHeaders: false }));

const createWriteLimiter = () => rateLimit({
  windowMs: 60 * 1000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Too many requests. Please try again in a minute.' },
});
const credentialWrites = createWriteLimiter();
const privateRoute = (req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
};

app.use('/api/firebase-registrations', privateRoute, createWriteLimiter(), require('./routes/firebaseRegistrations'));
app.use('/api/registration-review', privateRoute, createWriteLimiter(), require('./routes/registrationReview'));
app.use('/api/profiles', privateRoute, require('./routes/profiles'));
app.use('/api/push-devices', privateRoute, createWriteLimiter(), require('./routes/pushDevices'));
app.use('/api/account', privateRoute, createWriteLimiter(), require('./routes/account'));
app.use('/api/event-collaborators', privateRoute, createWriteLimiter(), require('./routes/eventCollaborators'));
app.use('/api/event-metrics', privateRoute, createWriteLimiter(), require('./routes/eventMetrics'));
app.use('/api/event-publication', privateRoute, createWriteLimiter(), require('./routes/eventPublication'));
app.use('/api/attendance', privateRoute, createWriteLimiter(), require('./routes/attendance'));
app.use('/api/governance', privateRoute, createWriteLimiter(), require('./routes/governance'));
app.use('/api/projects', privateRoute, createWriteLimiter(), require('./routes/projects'));
app.use('/api/teams', privateRoute, createWriteLimiter(), require('./routes/teams'));
app.use('/api/public-events', require('./routes/publicEvents'));
app.use('/api/credentials', (req, res, next) => {
  if (req.method === 'POST') return credentialWrites(req, res, next);
  return next();
}, require('./routes/credentials'));

app.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

app.use((req, res) => res.status(404).json({ message: 'Route not found.' }));

app.use((error, req, res, next) => {
  if (res.headersSent) return next(error);
  const status = error.statusCode || 500;
  if (status >= 500) console.error(`[ERROR] ${req.method} ${req.path}: ${error.message}`);
  return res.status(status).json({
    message: status >= 500 ? 'An internal error occurred.' : 'The request could not be processed.',
  });
});

module.exports = app;
