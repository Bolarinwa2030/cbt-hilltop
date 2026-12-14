import type { ExamStatus } from "../../generated/prisma/enums.js";

export interface ExamFilters {
    status?: ExamStatus;
    subjectId?: string;
    classId?: string;
    search?: string;
    createdById?: string;
    page: number;
    pageSize: number;
}

export interface CreateExamData {
    title: string;
    instructions?: string;
    subjectId: string;
    classId: string;
    createdById: string;
    durationMinutes: number;
    startsAt: Date;
    endsAt: Date;
    marksPerQuestion: number;
    passMark: number;
    shuffleQuestions: boolean;
    shuffleOptions: boolean;
    questionIds: string[];
}

export interface UpdateExamData {
    title?: string;
    instructions?: string | null;
    subjectId?: string;
    classId?: string;
    durationMinutes?: number;
    startsAt?: Date;
    endsAt?: Date;
    marksPerQuestion?: number;
    passMark?: number;
    shuffleQuestions?: boolean;
    shuffleOptions?: boolean;
    questionIds?: string[];
    status?: ExamStatus; // set by the service only
    approvedById?: string | null;
    approvedAt?: Date | null;
}
