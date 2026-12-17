const readline = require("readline");
const bcrypt = require("bcryptjs");
const env = require("../config/env");
const { connectDB, disconnectDB } = require("../config/db");
const userRepository = require("../modules/users/user.repository");
const { recordAuthAudit } = require("../modules/auth/auth.audit");
const logger = require("../utils/logger");

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const parseArgs = (argv) => {
  const result = {};
  for (const arg of argv) {
    if (arg.startsWith("--name=")) result.name = arg.slice("--name=".length);
    else if (arg.startsWith("--email=")) result.email = arg.slice("--email=".length);
    else if (arg.startsWith("--password=")) result.password = arg.slice("--password=".length);
  }
  return result;
};

const promptQuestion = (rl, label) =>
  new Promise((resolve) => {
    rl.question(label, (answer) => resolve(answer));
  });

const resolveCredentials = async () => {
  const args = parseArgs(process.argv.slice(2));
  let name = args.name ?? process.env.ADMIN_NAME ?? "";
  let email = args.email ?? process.env.ADMIN_EMAIL ?? "";
  let password = args.password ?? process.env.ADMIN_PASSWORD ?? "";

  if ((!name || !email || !password) && process.stdin.isTTY) {
    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
    });
    try {
      if (!name) name = await promptQuestion(rl, "Administrator name: ");
      if (!email) email = await promptQuestion(rl, "Administrator email: ");
      if (!password) password = await promptQuestion(rl, "Administrator password (min 8 chars): ");
    } finally {
      rl.close();
    }
  }

  name = String(name).trim();
  email = String(email).toLowerCase().trim();
  password = String(password);

  if (!name || !email || !password) {
    throw new Error(
      "Missing administrator details. Provide ADMIN_NAME, ADMIN_EMAIL, ADMIN_PASSWORD env vars or --name, --email, --password flags."
    );
  }

  if (!EMAIL_REGEX.test(email)) {
    throw new Error("Invalid administrator email format.");
  }

  if (password.length < 8) {
    throw new Error("Administrator password must be at least 8 characters long.");
  }

  return { name, email, password };
};

const run = async () => {
  // Ensure validated env config is loaded
  void env.jwtSecret;

  const { name, email, password } = await resolveCredentials();
  await connectDB();

  try {
    const existing = await userRepository.findByEmail(email);
    if (existing) {
      throw new Error(`An account with email ${email} already exists.`);
    }

    const hashedPassword = await bcrypt.hash(password, 12);
    const admin = await userRepository.createUser({
      name,
      email,
      password: hashedPassword,
      role: "admin",
    });

    await recordAuthAudit({
      event: "ADMIN_PROVISIONED",
      outcome: "success",
      userId: admin._id,
      email: admin.email,
      reason: "Provisioned via backend script",
    });

    logger.info("ProvisionAdmin", "Administrator account provisioned", {
      id: String(admin._id),
      email: admin.email,
      role: admin.role,
    });
  } finally {
    await disconnectDB();
  }
};

run().catch((err) => {
  logger.error("ProvisionAdmin", "Provisioning failed", { error: err.message });
  process.exitCode = 1;
});
