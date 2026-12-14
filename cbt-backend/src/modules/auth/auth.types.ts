export type UserRole = "ADMIN" | "STUDENT" | "TEACHER";

export interface AuthUser {
    id: string;
    role: UserRole;
    email: string | null;
    displayName: string | null;
    passwordHash: string;
    passwordIsSurname: boolean;
    isActive: boolean;
    mustChangePassword: boolean;

    student?: {
        admissionNumber: string;
        surname: string;
        firstName: string;
    } | null;

    teacher?: {
        fullName: string;
    } | null;
}

// JWT payload types
export interface AccessTokenPayload {
    sub: string;
    role: UserRole;
    tokenType: "ACCESS";
    jti: string;
}

export interface AccessToken extends AccessTokenPayload {
    exp: number;
}

export type PasswordChangeToken = {
    sub: string;
    tokenType: "PASSWORD_CHANGE";
};

export type JwtPayload = AccessToken | PasswordChangeToken;
