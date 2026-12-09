const cors = require('cors');
const env = require('./config/env');
const express = require('express');
const helmet = require('helmet');
const routes = require('./routes');
const notFound = require('./middlewares/notFound');
const errorHandler = require('./middlewares/errorHandler');

const app = express();

// security headers first, so even error responses carry them
app.use(helmet());
app.use(cors({ origin: env.corsOrigin }));
app.use(express.json());
app.use(express.json());

app.use('/api', routes);

// order matters: 404 after all routes, error handler last
app.use(notFound);
app.use(errorHandler);

module.exports = app;