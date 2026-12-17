const express = require("express");
const { verifyInternalService } = require("./session.middleware");
const sessionController = require("./session.controller");

const router = express.Router();

router.use(express.json({ limit: "64kb" }));
router.use(verifyInternalService);

router.post("/", sessionController.createInternalSession);
router.post("/:sessionId/events", sessionController.ingestInternalEvent);
router.post("/:sessionId/close", sessionController.closeInternalSession);

module.exports = router;
