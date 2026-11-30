const { z } = require('zod');

const listQuery = z.object({
  search: z.string().trim().max(100, 'Search must be at most 100 characters').optional(),
  status: z
    .enum(['PROTOTYPE', 'ACTIVE', 'OBSOLETE'], { error: 'Status must be PROTOTYPE, ACTIVE or OBSOLETE' })
    .optional(),
  // query strings are text, coerce turns them into numbers
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

const idParam = z.object({
  id: z.coerce.number({ error: 'Id must be a number' }).int().positive(),
});

const name = z
  .string({ error: 'Name is required' })
  .trim()
  .min(1, 'Name is required')
  .max(200, 'Name must be at most 200 characters');
const description = z.string().trim().max(1000, 'Description must be at most 1000 characters');
const uom = z.string().trim().min(1, 'Unit of measure is required').max(10, 'Unit of measure must be at most 10 characters');

// lifecycleStatus is not accepted here, only change orders move an item through its lifecycle
const createItem = z.object({
  itemNumber: z
    .string({ error: 'Item number is required' })
    .trim()
    .min(1, 'Item number is required')
    .max(30, 'Item number must be at most 30 characters'),
  name,
  itemType: z.enum(['MAKE', 'BUY', 'ASSEMBLY'], { error: 'Item type must be MAKE, BUY or ASSEMBLY' }),
  description: description.optional(),
  uom: uom.optional(),
});

// every field is optional, but at least one must be there
const updateItem = z
  .object({ name: name.optional(), description: description.optional(), uom: uom.optional() })
  .refine((values) => Object.values(values).some((value) => value !== undefined), {
    message: 'Nothing to update',
  });

module.exports = { listQuery, idParam, createItem, updateItem };