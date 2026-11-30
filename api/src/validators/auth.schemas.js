const { z } = require('zod');

// Emails are stored in lowercase
const email = z
    .string({ error: 'Email is required!' })
    .trim().toLowerCase()
    .email('Enter a valid email address')
    .max(255, 'Email must be at most 255 characters.');

// bcrypt only reads the first 72 bytes, so a longer password is refused instead of silently cut
const registerSchema = z.object({
    email,
    password: z
            .string({ error : 'Password is required'})
            .min(12 , 'Password should be at least 12 characters long!')
            .max(72 , 'Password should be at most 72 characters long!')
});

// a login does not repeat the password rules, it only needs something to compare
const loginSchema = z.object({
  email,
  password: z
    .string({ error: 'Password is required' })
    .min(1, 'Password is required')
    .max(72, 'Password must be at most 72 characters'),
});

module.exports = { registerSchema , loginSchema };