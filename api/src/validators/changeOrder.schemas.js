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

module.exports = { listQuery };