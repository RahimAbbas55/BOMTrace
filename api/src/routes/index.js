const express = require('express');
const healthRoutes = require('./health.routes');
const authRoutes = require('./auth.router')
const itemRoutes = require('./item.routes');
// Initialize the router
const router = express.Router();

// Using the routes
router.use('/health' , healthRoutes);
router.use('/auth', authRoutes);
router.use('/items', itemRoutes);
// Exporting routes
module.exports = router;