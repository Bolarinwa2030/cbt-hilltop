import fp from "fastify-plugin";

// Database enums are UPPER_CASE; the contract speaks lower_case
// (roles: admin; statuses: pending_approval). Convert at the edge so the
// rest of the code can keep using the Prisma enums.
const ENUM_KEYS = new Set(["role", "status", "phase", "gender"]);
const UPPER = /^[A-Z][A-Z_]*$/;

function convert(value: unknown): unknown {
    if (Array.isArray(value)) return value.map(convert);
    if (value instanceof Date || value === null || typeof value !== "object") return value;
    const out: Record<string, unknown> = {};
    for (const [key, v] of Object.entries(value as Record<string, unknown>)) {
        if (ENUM_KEYS.has(key) && typeof v === "string" && UPPER.test(v)) {
            out[key] = v.toLowerCase();
        } else {
            out[key] = convert(v);
        }
    }
    return out;
}

export default fp(async (app) => {
    app.addHook("preSerialization", async (_request, _reply, payload) => convert(payload));
});
