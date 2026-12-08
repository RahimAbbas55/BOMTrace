const { z } = require('zod');

const id = (label) => z.number({ error: `${label} is required` }).int().positive();

const createBomLine = z.object({
  parentItemId: id('Parent item id'),
  childItemId: id('Child item id'),
  quantity: z
    .number({ error: 'Quantity must be a number' })
    .positive('Quantity must be greater than zero')
    .max(99999999, 'Quantity is too large'),
});

module.exports = { createBomLine };