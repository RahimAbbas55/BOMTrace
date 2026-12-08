const { z } = require('zod');

const listQuery = z.object({
  status: z
    .enum(['DRAFT', 'SUBMITTED', 'APPROVED', 'REJECTED', 'IMPLEMENTED'], {
      error: 'Status must be DRAFT, SUBMITTED, APPROVED, REJECTED or IMPLEMENTED',
    })
    .optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

const createChangeOrder = z.object({
  title: z
    .string({ error: 'Title is required' })
    .trim()
    .min(1, 'Title is required')
    .max(200, 'Title must be at most 200 characters'),
  description: z.string().trim().max(2000, 'Description must be at most 2000 characters').optional(),
});

// the package decides what each change type needs, this only checks the shape
const addLine = z.object({
  itemId: z.number({ error: 'Item id is required' }).int().positive(),
  changeType: z.enum(['ADD_COMPONENT', 'REMOVE_COMPONENT', 'CHANGE_QTY', 'LIFECYCLE_CHANGE'], {
    error: 'Change type must be ADD_COMPONENT, REMOVE_COMPONENT, CHANGE_QTY or LIFECYCLE_CHANGE',
  }),
  newValue: z.union([z.string().trim().min(1).max(100), z.number()]).optional(),
  relatedItemId: z.number().int().positive().optional(),
});

module.exports = { listQuery, createChangeOrder, addLine };