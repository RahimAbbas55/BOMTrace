const itemModel = require('../models/item.model');
const asyncHandler = require('../utils/asyncHandler');
const AppError = require('../utils/AppError');

const list = asyncHandler(async (req, res) => {
  const { search, status, page, pageSize } = req.valid.query;
  const { items, total } = await itemModel.list(req.db, { search, status, page, pageSize });

  res.json({ items, page, pageSize, total, totalPages: Math.ceil(total / pageSize) });
});

const getOne = asyncHandler(async (req, res) => {
  const { id } = req.valid.params;
  const item = await itemModel.findById(req.db, id);

  if (!item) {
    throw new AppError(`Item not found: ${id}`, 404);
  }
  res.json({ item });
});

const create = asyncHandler(async (req, res) => {
  const id = await itemModel.create(req.db, { createdBy: req.user.id, ...req.valid.body });
  await req.db.commit();

  const item = await itemModel.findById(req.db, id);
  res.status(201).json({ item });
});

const update = asyncHandler(async (req, res) => {
  const { id } = req.valid.params;
  await itemModel.update(req.db, id, req.valid.body);
  await req.db.commit();

  const item = await itemModel.findById(req.db, id);
  res.json({ item });
});

module.exports = { list, getOne, create, update };