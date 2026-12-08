const changeOrderModel = require('../models/changeOrder.model');
const asyncHandler = require('../utils/asyncHandler');
const AppError = require('../utils/AppError');

const list = asyncHandler(async (req, res) => {
  const { status, page, pageSize } = req.valid.query;
  const { changeOrders, total } = await changeOrderModel.list(req.db, { status, page, pageSize });

  res.json({ changeOrders, page, pageSize, total, totalPages: Math.ceil(total / pageSize) });
});

const getOne = asyncHandler(async (req, res) => {
  const { id } = req.valid.params;

  const changeOrder = await changeOrderModel.findById(req.db, id);
  if (!changeOrder) {
    throw new AppError(`Change order not found: ${id}`, 404);
  }

  const lines = await changeOrderModel.findLines(req.db, id);
  const approvals = await changeOrderModel.findApprovals(req.db, id);

  res.json({ changeOrder: { ...changeOrder, lines, approvals } });
});

module.exports = { list, getOne };