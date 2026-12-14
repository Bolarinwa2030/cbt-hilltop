export type ExamPhase = "upcoming" | "open" | "closed";

/** Derived from the server clock; never stored. */
export function examPhase(startsAt: Date, endsAt: Date, now = new Date()): ExamPhase {
    if (now < startsAt) return "upcoming";
    if (now <= endsAt) return "open";
    return "closed";
}
