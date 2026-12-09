const express = require('express');
const changeOrderController = require('../controllers/changeOrder.controller');
const authenticate = require('../middlewares/authenticate');
const requireRole = require('../middlewares/requireRole');
const validate = require('../middlewares/validate');
const dbSession = require('../middlewares/dbSession');
const auditUser = require('../middlewares/auditUser');
const { idParam } = require('../validators/item.schemas');
const {
  listQuery, createChangeOrder, addLine, approveBody, rejectBody,
} = require('../validators/changeOrder.schemas');

const router = express.Router();

router.get('/', authenticate, validate(listQuery, 'query'), dbSession, changeOrderController.list);
router.get('/:id', authenticate, validate(idParam, 'params'), dbSession, changeOrderController.getOne);
router.get('/:id/impact', authenticate, validate(idParam, 'params'), dbSession, changeOrderController.impact);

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

// decisions: only approvers, refused before a database connection is taken
router.post(
  '/:id/approve',
  authenticate,
  requireRole('APPROVER'),
  validate(idParam, 'params'),
  validate(approveBody),
  dbSession,
  auditUser,
  changeOrderController.approve
);
router.post(
  '/:id/reject',
  authenticate,
  requireRole('APPROVER'),
  validate(idParam, 'params'),
  validate(rejectBody),
  dbSession,
  auditUser,
  changeOrderController.reject
);
router.post(
  '/:id/implement',
  authenticate,
  requireRole('APPROVER'),
  validate(idParam, 'params'),
  dbSession,
  auditUser,
  changeOrderController.implement
);

module.exports = router;