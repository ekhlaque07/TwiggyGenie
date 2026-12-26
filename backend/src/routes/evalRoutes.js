
const express = require("express");

const {
    generateEvalToken
} = require("../controllers/evalController");

const router = express.Router();

router.post("/token", generateEvalToken);

module.exports = router;
