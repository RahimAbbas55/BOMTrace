const express = require('express');
const healthRoutes = require('./health.routes');
const authRoutes = require('./auth.routes')
const itemRoutes = require('./item.routes');
const bomLineRoutes = require('./bomLine.routes');
const changeOrderRoutes = require('./changeOrder.routes');
// Initialize the router
const router = express.Router();

// Using the routes
router.use('/health' , healthRoutes);
router.use('/auth', authRoutes);
router.use('/items', itemRoutes);
router.use('/bom-lines', bomLineRoutes);
router.use('/change-orders', changeOrderRoutes);
// Exporting routes
module.exports = router;