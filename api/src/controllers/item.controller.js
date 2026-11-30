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

module.exports = { list, getOne };