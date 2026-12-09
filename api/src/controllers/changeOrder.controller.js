const changeOrderModel = require('../models/changeOrder.model');
const asyncHandler = require('../utils/asyncHandler');
const AppError = require('../utils/AppError');

// header, lines and approvals of one change order, or null
async function loadDetail(conn, id) {
  const changeOrder = await changeOrderModel.findById(conn, id);
  if (!changeOrder) return null;

  const lines = await changeOrderModel.findLines(conn, id);
  const approvals = await changeOrderModel.findApprovals(conn, id);
  return { ...changeOrder, lines, approvals };
}

const list = asyncHandler(async (req, res) => {
  const { status, page, pageSize } = req.valid.query;
  const { changeOrders, total } = await changeOrderModel.list(req.db, { status, page, pageSize });

  res.json({ changeOrders, page, pageSize, total, totalPages: Math.ceil(total / pageSize) });
});

const getOne = asyncHandler(async (req, res) => {
  const { id } = req.valid.params;

  const changeOrder = await loadDetail(req.db, id);
  if (!changeOrder) {
    throw new AppError(`Change order not found: ${id}`, 404);
  }
  res.json({ changeOrder });
});

// the creator comes from the token, never from the body
const create = asyncHandler(async (req, res) => {
  const id = await changeOrderModel.create(req.db, { createdBy: req.user.id, ...req.valid.body });
  await req.db.commit();

  res.status(201).json({ changeOrder: await loadDetail(req.db, id) });
});

const addLine = asyncHandler(async (req, res) => {
  const { id } = req.valid.params;
  await changeOrderModel.addLine(req.db, id, req.valid.body);
  await req.db.commit();

  res.status(201).json({ changeOrder: await loadDetail(req.db, id) });
});

const submit = asyncHandler(async (req, res) => {
  const { id } = req.valid.params;
  await changeOrderModel.submit(req.db, id);
  await req.db.commit();

  res.json({ changeOrder: await loadDetail(req.db, id) });
});

// the deciding user is always the one in the token
const approve = asyncHandler(async (req, res) => {
  const { id } = req.valid.params;
  await changeOrderModel.approve(req.db, id, req.user.id, req.valid.body.comments);
  await req.db.commit();

  res.json({ changeOrder: await loadDetail(req.db, id) });
});

const reject = asyncHandler(async (req, res) => {
  const { id } = req.valid.params;
  await changeOrderModel.reject(req.db, id, req.user.id, req.valid.body.comments);
  await req.db.commit();

  res.json({ changeOrder: await loadDetail(req.db, id) });
});

const implement = asyncHandler(async (req, res) => {
  const { id } = req.valid.params;
  await changeOrderModel.implement(req.db, id, req.user.id);
  await req.db.commit();

  res.json({ changeOrder: await loadDetail(req.db, id) });
});

const impact = asyncHandler(async (req, res) => {
  const { id } = req.valid.params;
  const lines = await changeOrderModel.impact(req.db, id);

  res.json({ changeOrderId: id, lines });
});

module.exports = { list, getOne, create, addLine, submit, approve, reject, implement, impact };