const express = require('express');
const changeOrderController = require('../controllers/changeOrder.controller');
const authenticate = require('../middlewares/authenticate');
const validate = require('../middlewares/validate');
const dbSession = require('../middlewares/dbSession');
const auditUser = require('../middlewares/auditUser');
const { idParam } = require('../validators/item.schemas');
const { listQuery, createChangeOrder, addLine } = require('../validators/changeOrder.schemas');

const router = express.Router();

router.get('/', authenticate, validate(listQuery, 'query'), dbSession, changeOrderController.list);
router.get('/:id', authenticate, validate(idParam, 'params'), dbSession, changeOrderController.getOne);

// writes carry the acting user into the audit trail
router.post('/', authenticate, validate(createChangeOrder), dbSession, auditUser, changeOrderController.create);
router.post(
  '/:id/items',
  authenticate,
  validate(idParam, 'params'),
  validate(addLine),
  dbSession,
  auditUser,
  changeOrderController.addLine
);
router.post(
  '/:id/submit',
  authenticate,
  validate(idParam, 'params'),
  dbSession,
  auditUser,
  changeOrderController.submit
);

module.exports = router;