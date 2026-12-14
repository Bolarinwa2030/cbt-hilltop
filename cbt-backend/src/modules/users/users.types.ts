export type UserRole = "ADMIN" | "STUDENT" | "TEACHER";


export interface User {
    id: string;
    role: UserRole;
    email: string | null;
    passwordHash: string;
    isActive: boolean;
    mustChangePassword: boolean;

// student?: {} | null in this case "?" mean the propety is optional or | null or can be explicitly contain null
    student?: {
        admissionNumber: string;
        surname: string;
        firstName: string;
    } | null;

    teacher?: {
        fullName: string;
    } | null;

}