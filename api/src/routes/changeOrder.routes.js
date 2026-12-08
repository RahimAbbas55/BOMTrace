const express = require('express');
const changeOrderController = require('../controllers/changeOrder.controller');
const authenticate = require('../middlewares/authenticate');
const validate = require('../middlewares/validate');
const dbSession = require('../middlewares/dbSession');
const { idParam } = require('../validators/item.schemas');
const { listQuery } = require('../validators/changeOrder.schemas');

const router = express.Router();

router.get('/', authenticate, validate(listQuery, 'query'), dbSession, changeOrderController.list);
router.get('/:id', authenticate, validate(idParam, 'params'), dbSession, changeOrderController.getOne);

module.exports = router;