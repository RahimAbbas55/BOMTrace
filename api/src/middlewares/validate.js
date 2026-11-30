const AppError = require('../utils/AppError');

// Checks req[source] against a Zod schema, source is body, query or params.
// On success the cleaned values are in req.valid[source], controllers read them from there.
function validate(schema, source = 'body') {
  return (req, res, next) => {
    const result = schema.safeParse(req[source]);

    if (!result.success) {
      const message = result.error.issues
        .map((issue) => (issue.path.length > 0 ? `${issue.path.join('.')}: ` : '') + issue.message)
        .join('; ');
      return next(new AppError(message, 400));
    }

    req.valid = { ...req.valid, [source]: result.data };
    return next();
  };
}

module.exports = validate;