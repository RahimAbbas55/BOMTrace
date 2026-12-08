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

const createLine = asyncHandler(async (req, res) => {
  const id = await bomModel.createLine(req.db, req.valid.body);
  await req.db.commit();

  const line = await bomModel.findLine(req.db, id);
  res.status(201).json({ line });
});

const removeLine = asyncHandler(async (req, res) => {
  await bomModel.removeLine(req.db, req.valid.params.id);
  await req.db.commit();

  res.status(204).end();
});

module.exports = { getBom, getWhereUsed, createLine, removeLine };