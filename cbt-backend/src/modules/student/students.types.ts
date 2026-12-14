import type { Gender } from "../../generated/prisma/enums.js";

export interface CreateStudentData {
    email?: string;
    passwordHash: string;
    surname: string;
    firstName: string;
    gender: Gender;
    parentName?: string;
    parentPhone?: string;
    classId: string;
}

export interface UpdateStudentData {
    surname?: string;
    firstName?: string;
    classId?: string;
    gender?: Gender;
    email?: string;
    parentName?: string;
    parentPhone?: string;
    isActive?: boolean;
    passwordHash?: string;
}

export interface StudentQuery {
    classIds?: string[]; // set => restrict to these classes (teacher scope)
    classId?: string;
    status?: "active" | "inactive";
    search?: string;
    page: number;
    pageSize: number;
}
