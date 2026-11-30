const express = require('express');
const healthRoutes = require('./health.routes');
const authRoutes = require('./auth.router')
// Initialize the router
const router = express.Router();

// Using the routes
router.use('/health' , healthRoutes);
router.use('/auth', authRoutes);
// Exporting routes
module.exports = router;