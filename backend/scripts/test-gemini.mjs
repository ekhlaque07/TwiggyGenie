
import dotenv from "dotenv";
import { GoogleGenAI } from "@google/genai";

dotenv.config();

const apiKey = process.env.GEMINI_API_KEY;

const primaryModel =
    process.env.GEMINI_MODEL || "gemini-3.8-flash";

const fallbackModel =
    process.env.GEMINI_FALLBACK_MODEL || "gemini-3.5-flash-lite";

if (!apiKey) {
    console.error("ERROR: GEMINI_API_KEY is missing from .env");
    process.exit(1);
}

const ai = new GoogleGenAI({ apiKey });

const sleep = (ms) =>
    new Promise((resolve) => setTimeout(resolve, ms));

function isTemporaryError(error) {
    const message = `${error?.message || ""} ${error?.status || ""}`;

    return /503|429|UNAVAILABLE|RESOURCE_EXHAUSTED|high demand|overloaded/i
        .test(message);
}

async function callGemini(model) {
    return ai.interactions.create({
        model,
        input: "Reply with exactly this text: GEMINI_CONNECTED"
    });
}

async function testModel(model) {
    const maxAttempts = 3;

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        try {
            console.log(`\nTrying ${model} (attempt ${attempt}/${maxAttempts})`);

            const response = await callGemini(model);

            if (!response.output_text?.includes("GEMINI_CONNECTED")) {
                throw new Error("Unexpected Gemini response.");
            }

            console.log("\nGemini response:");
            console.log(response.output_text);

            console.log(`\nPASS: Connected using ${model}`);

            return true;

        } catch (error) {
            console.error(`Attempt ${attempt} failed: ${error.message}`);

            if (!isTemporaryError(error)) {
                throw error;
            }

            if (attempt < maxAttempts) {
                const delay = 2000 * (2 ** (attempt - 1));

                console.log(`Temporary capacity/rate error. Retrying in ${delay / 1000}s...`);

                await sleep(delay);
            }
        }
    }

    return false;
}

async function main() {
    console.log("================================");
    console.log("TWIGGY GENIE GEMINI TEST");
    console.log("================================");

    console.log("Primary model:", primaryModel);
    console.log("Fallback model:", fallbackModel);

    try {
        let success = await testModel(primaryModel);

        if (!success && fallbackModel !== primaryModel) {
            console.log("\nPrimary model unavailable.");
            console.log("Switching to fallback model...");

            success = await testModel(fallbackModel);
        }

        if (!success) {
            throw new Error("All configured Gemini models are temporarily unavailable.");
        }

        console.log("\n================================");
        console.log("GEMINI CONNECTION SUCCESSFUL");
        console.log("================================");

    } catch (error) {
        console.error("\nGEMINI TEST FAILED:");
        console.error(error.message);

        process.exitCode = 1;
    }
}

main();
