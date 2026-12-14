import fp from "fastify-plugin";
import type { FastifyError } from "fastify";
import { AppError, type FieldErrors } from "../errors/app-error.js";

type ValidationItem = {
    instancePath?: string;
    message?: string;
    params?: { issue?: { path?: (string | number)[]; message?: string } };
};

function toFieldErrors(items: ValidationItem[]): FieldErrors {
    const out: FieldErrors = {};
    for (const item of items) {
        const issuePath = item.params?.issue?.path;
        const path =
            issuePath && issuePath.length > 0
                ? issuePath.join(".")
                : (item.instancePath ?? "").replace(/^\//, "").replace(/\//g, ".");
        const key = path || "_root";
        if (!(key in out)) {
            out[key] = item.params?.issue?.message ?? item.message ?? "Invalid value";
        }
    }
    return out;
}

/**
 * One error shape for the whole API: { message, code, fieldErrors? }.
 * Validation failures are 422 (contract), never 400.
 */
export default fp(async (app) => {
    app.setErrorHandler((error: FastifyError | AppError, request, reply) => {
        if (error instanceof AppError) {
            return reply.status(error.statusCode).send({
                message: error.message,
                code: error.code,
                ...(error.fieldErrors ? { fieldErrors: error.fieldErrors } : {}),
            });
        }

        const fe = error as FastifyError;

        if (Array.isArray(fe.validation)) {
            const fieldErrors = toFieldErrors(fe.validation as ValidationItem[]);
            const first = Object.entries(fieldErrors)[0];
            return reply.status(422).send({
                message: first ? `${first[0]}: ${first[1]}` : "Validation failed",
                code: "VALIDATION_FAILED",
                fieldErrors,
            });
        }

        if (fe.code === "FST_ERR_CTP_INVALID_JSON_BODY" || fe.code === "FST_ERR_CTP_EMPTY_JSON_BODY") {
            return reply.status(422).send({
                message: "Request body must be valid JSON",
                code: "VALIDATION_FAILED",
                fieldErrors: { _root: "Request body must be valid JSON" },
            });
        }

        if (fe.statusCode && fe.statusCode >= 400 && fe.statusCode < 500) {
            return reply.status(fe.statusCode).send({
                message: fe.message,
                code: fe.code ?? "BAD_REQUEST",
            });
        }

        request.log.error(error);
        return reply.status(500).send({
            message: "Something went wrong on our side",
            code: "INTERNAL_ERROR",
        });
    });

    app.setNotFoundHandler((_request, reply) => {
        return reply.status(404).send({ message: "Route not found", code: "NOT_FOUND" });
    });
});
