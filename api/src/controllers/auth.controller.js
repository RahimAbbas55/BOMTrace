const userModel = require('../models/user.model');
const asyncHandler = require('../utils/asyncHandler');
const AppError = require('../utils/AppError');
const { hashPassword, verifyPassword } = require('../utils/password');
const { signToken } = require('../utils/token');

// checked when the email is unknown, so a miss takes as long as a wrong password
const DUMMY_HASH = '$2b$10$l4L/8FWMwFqeAqjpXNfOD.rewTYSaQ1izS07THxX69hJx3u29Fdde';

const publicUser = (user) => ({ id: user.id, email: user.email, role: user.role });

// anyone can register, and always as an ENGINEER, approvers are managed in the database
const register = asyncHandler(async (req, res) => {
  const { email, password } = req.valid.body;
  const passwordHash = await hashPassword(password);

  let id;
  try {
    id = await userModel.create(req.db, { email, passwordHash, role: 'ENGINEER' });
  } catch (err) {
    if (err.errorNum === 1) {
      throw new AppError('Email is already registered', 409);
    }
    throw err;
  }
  await req.db.commit();

  const user = { id, email, role: 'ENGINEER' };
  res.status(201).json({ user, token: signToken(user) });
});

const login = asyncHandler(async (req, res) => {
  const { email, password } = req.valid.body;

  const user = await userModel.findByEmail(req.db, email);
  const passwordOk = await verifyPassword(password, user ? user.passwordHash : DUMMY_HASH);

  // the same answer for an unknown email and a wrong password
  if (!user || !passwordOk) {
    throw new AppError('Invalid email or password', 401);
  }

  res.json({ user: publicUser(user), token: signToken(user) });
});

// reads the user again from the database, so a changed role shows up at once
const me = asyncHandler(async (req, res) => {
  const user = await userModel.findById(req.db, req.user.id);

  if (!user) {
    throw new AppError('Invalid or expired token', 401);
  }
  res.json({ user: publicUser(user) });
});

module.exports = { register, login, me };