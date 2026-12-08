const express = require('express');
const bomController = require('../controllers/bom.controller');
const authenticate = require('../middlewares/authenticate');
const validate = require('../middlewares/validate');
const dbSession = require('../middlewares/dbSession');
const auditUser = require('../middlewares/auditUser');
const { idParam } = require('../validators/item.schemas');
const { createBomLine } = require('../validators/bom.schemas');

const router = express.Router();

// writes carry the acting user into the audit trail
router.post('/', authenticate, validate(createBomLine), dbSession, auditUser, bomController.createLine);
router.delete('/:id', authenticate, validate(idParam, 'params'), dbSession, auditUser, bomController.removeLine);

module.exports = router;