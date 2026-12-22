const Decoy = require("./decoy.model");

const findAll = async (filter = {}) => {
  return Decoy.find(filter).sort({ serviceType: 1, decoyId: 1 });
};

const findByDecoyId = async (decoyId) => {
  return Decoy.findOne({ decoyId });
};

const findByHostAndPort = async (host, port, excludeDecoyId = null) => {
  const query = { host, port };
  if (excludeDecoyId) {
    query.decoyId = { $ne: excludeDecoyId };
  }
  return Decoy.findOne(query);
};

const createDecoy = async (data) => {
  return Decoy.create(data);
};

const updateConfigByDecoyId = async (decoyId, updates) => {
  return Decoy.findOneAndUpdate(
    { decoyId },
    { $set: updates },
    { new: true, runValidators: true }
  );
};

const recordHeartbeatByDecoyId = async (decoyId, heartbeatUpdates) => {
  return Decoy.findOneAndUpdate(
    { decoyId },
    { $set: heartbeatUpdates },
    { new: true, runValidators: true }
  );
};

const deleteByDecoyId = async (decoyId) => {
  return Decoy.findOneAndDelete({ decoyId });
};

module.exports = {
  findAll,
  findByDecoyId,
  findByHostAndPort,
  createDecoy,
  updateConfigByDecoyId,
  recordHeartbeatByDecoyId,
  deleteByDecoyId,
};
