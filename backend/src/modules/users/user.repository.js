const User = require("./user.model");

const findByEmail = async (email) => {
  return User.findOne({ email: email.toLowerCase().trim() });
};

const findByIdWithoutPassword = async (id) => {
  return User.findById(id).select("-password");
};

const findByIdWithPassword = async (id) => {
  return User.findById(id);
};

const createUser = async ({ name, email, password, role }) => {
  return User.create({
    name,
    email,
    password,
    ...(role ? { role } : {}),
  });
};

const updatePasswordAndRevokeSessions = async (id, hashedPassword) => {
  return User.findByIdAndUpdate(
    id,
    {
      $set: { password: hashedPassword },
      $inc: { tokenVersion: 1 },
    },
    { new: true }
  ).select("-password");
};

const incrementTokenVersion = async (id) => {
  return User.findByIdAndUpdate(
    id,
    { $inc: { tokenVersion: 1 } },
    { returnDocument: "after" }
  ).select("-password");
};

const findAllWithoutPassword = async () => {
  return User.find({}).select("-password").sort({ createdAt: -1 });
};

const updatePreferences = async (id, preferences) => {
  return User.findByIdAndUpdate(
    id,
    { $set: { preferences } },
    { returnDocument: "after", runValidators: true }
  ).select("-password");
};

module.exports = {
  findByEmail,
  findByIdWithoutPassword,
  findByIdWithPassword,
  findAllWithoutPassword,
  createUser,
  updatePasswordAndRevokeSessions,
  incrementTokenVersion,
  updatePreferences,
};
