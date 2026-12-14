import type { FastifyInstance } from "fastify";
import { ExamStatus, type Prisma } from "../../generated/prisma/client.js";
import { ExamFilters, CreateExamData, UpdateExamData } from "./exams.types.js";

const examSelect = {
    id: true,
    title: true,
    instructions: true,
    status: true,
    durationMinutes: true,
    startsAt: true,
    endsAt: true,
    marksPerQuestion: true,
    passMark: true,
    shuffleQuestions: true,
    shuffleOptions: true,
    rejectionComment: true,
    createdAt: true,
    updatedAt: true,
    createdById: true,
    subjectId: true,
    classId: true,
    finalizedAt: true,
    createdBy: {select: {id: true, fullName: true}},
    subject: {select: {id:true, name: true, code: true}},
    class: {select: {id: true, name: true}},
    approvedBy: {select: {id: true, email: true}},
    questions:{
        orderBy: {position: "asc"},
        select: {
            id: true,
            position: true,
            questionId: true,
            question:{
                select:{
                    id: true,
                    text: true,
                    options: true,
                },
            },
        },
    },
} satisfies Prisma.ExamSelect;
export type ExamDetails = Prisma.ExamGetPayload<{ select: typeof examSelect }>;

export const examListSelect = {
  id: true,
  title: true,
  status: true,
  durationMinutes: true,
  startsAt: true,
  endsAt: true,
  rejectionComment: true,
  createdAt: true,
  subjectId: true,
  classId: true,
  finalizedAt: true,
  createdBy: { select: { id: true, fullName: true } },
  subject: { select: { id: true, name: true } },
  class: { select: { id: true, name: true } },
  _count: { select: { questions: true } },
} satisfies Prisma.ExamSelect;


export type ExamListItem = Prisma.ExamGetPayload<{ select: typeof examListSelect }>;



export class ExamsRepository{
    constructor(private readonly app: FastifyInstance){}

    async findExamById(examId: string): Promise<ExamDetails | null> {
        return this.app.prisma.exam.findUnique({
            where: {
                id: examId,
            },
            select: examSelect,
        });
    }

    async findAllExam(filters: ExamFilters) {
        const where ={
            createdById: filters.createdById,
            subjectId: filters.subjectId,
            classId: filters.classId,
            status: filters.status,
        
            OR: filters.search
            ? [
                {title:{contains: filters.search, mode: "insensitive" as const}},
                {subject: {
                    is: {
                        name: {
                            contains: filters.search,
                            mode: "insensitive" as const,
                        }
                    }
                }}
            ]
            : undefined,
        };

        const [items, total] = await this.app.prisma.$transaction([
            this.app.prisma.exam.findMany({
                where,
                select: examListSelect,

            orderBy:[{createdAt: "desc"},{id: "asc"}],
            skip: (filters.page -1 ) * filters.pageSize,
            take: filters.pageSize,
            }),
            this.app.prisma.exam.count({where}),
        ]);
        return ({items, total});
    }

    async createExam(data: CreateExamData) {
        return this.app.prisma.exam.create({
            data: {
                title: data.title,
                instructions: data.instructions,
                subject:{connect:{id: data.subjectId}},
                class: {connect:{id: data.classId}},
                status: "DRAFT",
                createdBy: {connect:{id: data.createdById}},
                durationMinutes: data.durationMinutes,
                startsAt: data.startsAt,
                endsAt: data.endsAt,
                marksPerQuestion: data.marksPerQuestion,
                passMark: data.passMark,
                shuffleOptions: data.shuffleOptions,
                shuffleQuestions: data.shuffleQuestions,
                questions: {
                    create: data.questionIds.map((questionId, index) => ({
                        questionId,
                        position: index + 1
                    })),
                },

            },
            select: examSelect,
        })
    }

    async updateExam (examId: string, data: UpdateExamData) {
        return this.app.prisma.$transaction(async (tx) => {
            if (data.questionIds !== undefined){
                await tx.examQuestion.deleteMany({where: {examId}});
            }
            return tx.exam.update({
            where: {
                id: examId
            },
            data: {
                title: data.title,
                instructions: data.instructions,
                subjectId: data.subjectId,
                classId: data.classId,
                durationMinutes: data.durationMinutes,
                startsAt: data.startsAt,
                endsAt: data.endsAt,
                marksPerQuestion: data.marksPerQuestion,
                passMark: data.passMark,
                shuffleQuestions: data.shuffleQuestions,
                shuffleOptions: data.shuffleOptions,
                status: data.status,
                approvedById: data.approvedById,
                approvedAt: data.approvedAt,
                questions: data.questionIds ? {
                    create: data.questionIds.map((questionId, index) => ({
                        questionId,
                        position: index +1,
                    })),
                } :undefined,
            },
            select: examSelect, 
        });
        });
        
    }

    async findTeacherAssignment (classId: string, subjectId: string, teacherId: string) {
        return this.app.prisma.classSubject.findUnique({
            where:{
                classId_subjectId: {classId, subjectId},
            },
            select: {teacherId: true}
        })
    }

    async findValidQuestions (
        questionIds: string[], 
        teacherId: string, 
        subjectId: string, 
        classId: string, ) {
        return this.app.prisma.question.findMany({
            where: {
                id: {in: questionIds},
                createdById: teacherId,
                subjectId: subjectId,
                classId: classId,
            },
            select: {
                id: true,
            }

        })
    }

    async findExamForUpdate(examId: string){
        return this.app.prisma.exam.findUnique({
            where: {
                id: examId,
            },
            select:{
                id: true,
                createdById: true,
                classId: true,
                subjectId: true,
                status: true,
                startsAt: true,
                endsAt: true,
                marksPerQuestion: true,
                passMark: true,
                questions: {
                    select: {
                        questionId: true,
                    }
                }
            }
        })
    }

    async findExamForOwnerCheck(examId: string) {
        return this.app.prisma.exam.findUnique({
            where: {
                id: examId,
            },
            select: {
                id: true,
                createdById: true,
                status: true,
            }
        })
    }

    async examDelete(examId: string) {
        return this.app.prisma.exam.delete({
            where: {
                id: examId
            },
            select: {
                id: true,
            }
        })
    }

    async submitExamForApproval(examId: string) {
        return this.app.prisma.exam.update({
            where: {
                id: examId
            },
            data: {status: "PENDING_APPROVAL", rejectionComment: null},
            select: examSelect,
        })
    }

    async approveExam(examId: string, adminUserId: string) {
        return this.app.prisma.exam.update({
            where: {
                id: examId
            },
            data: {
                status: "APPROVED",
                approvedById: adminUserId,
                approvedAt: new Date(),
            },
            select: examSelect,
        })
    }

    async rejectExam(examId: string, comment: string) {
        return this.app.prisma.exam.update({
            where: {id: examId},
            data: {
                status: "REJECTED",
                rejectionComment: comment,
                approvedById: null,
                approvedAt: null,
            },
            select: examSelect
        })
    }

    async findExamPreview(examId: string) {
        return this.app.prisma.exam.findUnique({
            where: { id: examId },
            select: {
                id: true,
                title: true,
                instructions: true,
                durationMinutes: true,
                marksPerQuestion: true,
                passMark: true,
                shuffleOptions: true,
                shuffleQuestions: true,
                subjectId: true,
                classId: true,
                class: { select: { id: true, name: true } },
                subject: { select: { id: true, name: true, code: true } },
                rejectionComment: true,
                status: true,
                startsAt: true,
                endsAt: true,
                createdById: true,
                questions: {
                    orderBy: { position: "asc" },
                    select: {
                        position: true,
                        question: {
                            select: {
                                id: true,
                                text: true,
                                options: true,
                                correctOptionId: true,
                            },
                        },
                    },
                },
            },
        });
    }
}
