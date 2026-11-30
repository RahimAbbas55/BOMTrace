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

module.exports = { listQuery, idParam };