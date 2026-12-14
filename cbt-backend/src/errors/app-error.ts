export type FieldErrors = Record<string, string>;

export class AppError extends Error {
    constructor(
        public statusCode: number,
        message: string,
        public code: string = defaultCode(statusCode),
        public fieldErrors?: FieldErrors,
    ) {
        super(message);
        this.name = "AppError";
    }
}

function defaultCode(statusCode: number): string {
    switch (statusCode) {
        case 400: return "BAD_REQUEST";
        case 401: return "UNAUTHENTICATED";
        case 403: return "FORBIDDEN";
        case 404: return "NOT_FOUND";
        case 409: return "CONFLICT";
        case 422: return "VALIDATION_FAILED";
        case 429: return "TOO_MANY_REQUESTS";
        default: return "INTERNAL_ERROR";
    }
}

/** 422 helper: one field, one message. */
export function validationError(field: string, message: string): AppError {
    return new AppError(422, message, "VALIDATION_FAILED", { [field]: message });
}
