const express = require('express');
const itemController = require('../controllers/item.controller');
const authenticate = require('../middlewares/authenticate');
const validate = require('../middlewares/validate');
const dbSession = require('../middlewares/dbSession');
const { listQuery, idParam } = require('../validators/item.schemas');

const router = express.Router();

// reads: who, then what, and only then a database connection
router.get('/', authenticate, validate(listQuery, 'query'), dbSession, itemController.list);
router.get('/:id', authenticate, validate(idParam, 'params'), dbSession, itemController.getOne);

module.exports = router;