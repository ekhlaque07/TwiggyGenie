
const { z } = require("zod");

const evalTokenSchema = z.object({
    diet: z.enum([
        "veg",
        "jain",
        "eggetarian",
        "nonveg"
    ]),

    allergens: z.array(
        z.string()
            .trim()
            .min(1)
            .max(60)
    )
        .max(30)
        .default([]),

    city: z.string()
        .trim()
        .min(2)
        .max(100),

    budget: z.number()
        .finite()
        .positive()
        .max(100000)
        .default(500)
}).strict();

module.exports = {
    evalTokenSchema
};
