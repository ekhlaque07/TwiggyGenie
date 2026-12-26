
const { evalTokenSchema } = require("../validators/evalValidator");
const evalService = require("../services/evalService");

const generateEvalToken = async (req, res, next) => {
    try {
        const validatedData = evalTokenSchema.parse(req.body);

        const result = await evalService.createEvalUser(
            validatedData
        );

        res.status(201).json(result);
    } catch (error) {
        next(error);
    }
};

module.exports = {
    generateEvalToken
};
