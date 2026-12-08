const express = require('express');
const itemController = require('../controllers/item.controller');
const authenticate = require('../middlewares/authenticate');
const validate = require('../middlewares/validate');
const dbSession = require('../middlewares/dbSession');
const auditUser = require('../middlewares/auditUser');
const bomController = require('../controllers/bom.controller');
const { listQuery, idParam, createItem, updateItem } = require('../validators/item.schemas');

const router = express.Router();

// reads: who, then what, and only then a database connection
router.get('/', authenticate, validate(listQuery, 'query'), dbSession, itemController.list);
router.get('/:id', authenticate, validate(idParam, 'params'), dbSession, itemController.getOne);
router.get('/:id/bom', authenticate, validate(idParam, 'params'), dbSession, bomController.getBom);
router.get('/:id/where-used', authenticate, validate(idParam, 'params'), dbSession, bomController.getWhereUsed);

// writes: the same, plus the acting user for the audit trail on the request connection
router.post('/', authenticate, validate(createItem), dbSession, auditUser, itemController.create);
router.patch(
  '/:id',
  authenticate,
  validate(idParam, 'params'),
  validate(updateItem),
  dbSession,
  auditUser,
  itemController.update
);

module.exports = router;