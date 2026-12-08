const bomModel = require('../models/bom.model');
const asyncHandler = require('../utils/asyncHandler');

const getBom = asyncHandler(async (req, res) => {
  const { id } = req.valid.params;
  const lines = await bomModel.explode(req.db, id);

  res.json({ itemId: id, lines });
});

const getWhereUsed = asyncHandler(async (req, res) => {
  const { id } = req.valid.params;
  const parents = await bomModel.whereUsed(req.db, id);

  res.json({ itemId: id, parents });
});

module.exports = { getBom, getWhereUsed };