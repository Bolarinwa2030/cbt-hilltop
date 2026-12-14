export interface ImportedQuestion {
    text: string;
    options: string[];
    correctIndex: number | null;
    issues: string[];
}

const QUESTION_START = /^(?:q(?:uestion)?\s*)?(\d+)\s*[.):\-]\s*(.+)$/i;
const OPTION = /^\(?([A-Ea-e])[.)]\s*(.+)$/;
const ANSWER = /^(?:answer|ans|correct(?:\s+answer)?)\s*[:\-]?\s*\(?([A-Ea-e])\)?\s*$/i;

interface Draft {
    text: string;
    options: string[];
    correctIndex: number | null;
    answerLetter: string | null;
}

/**
 * Parses plain text extracted from a .docx. Understands:
 *   1. Question text            (the number is optional; a blank line also starts a new question)
 *   A. option   B) option       (a trailing * marks the correct option)
 *   Answer: B
 * Nothing is saved; problems are returned as `issues` for the teacher to fix on screen.
 */
export function parseQuestions(raw: string): ImportedQuestion[] {
    const drafts: Draft[] = [];
    let current = null as Draft | null;
    let previousBlank = true;

    const start = (text: string) => {
        current = { text, options: [], correctIndex: null, answerLetter: null };
        drafts.push(current);
    };

    for (const rawLine of raw.split(/\r?\n/)) {
        const line = rawLine.trim();
        if (!line) {
            previousBlank = true;
            continue;
        }

        const answer = ANSWER.exec(line);
        if (answer && current) {
            current.answerLetter = answer[1].toUpperCase();
            previousBlank = false;
            continue;
        }

        const option = OPTION.exec(line);
        if (option && current) {
            let text = option[2].trim();
            if (text.endsWith("*")) {
                text = text.slice(0, -1).trim();
                current.correctIndex = current.options.length;
            }
            current.options.push(text);
            previousBlank = false;
            continue;
        }

        const numbered = QUESTION_START.exec(line);
        if (numbered) {
            start(numbered[2].trim());
        } else if (!current || (current.options.length > 0 && previousBlank)) {
            start(line);
        } else if (current.options.length === 0) {
            current.text += ` ${line}`; // question text wrapped over several lines
        } else {
            current.options[current.options.length - 1] += ` ${line}`;
        }
        previousBlank = false;
    }

    return drafts.map((d) => {
        const issues: string[] = [];
        let correctIndex = d.correctIndex;

        if (d.answerLetter) {
            const idx = d.answerLetter.charCodeAt(0) - 65;
            if (idx < d.options.length) correctIndex = idx;
            else issues.push(`Answer ${d.answerLetter} does not match any option`);
        }
        if (!d.text) issues.push("Question text is missing");
        if (d.options.length < 2) issues.push("Needs at least 2 options");
        if (d.options.length > 5) issues.push("Has more than 5 options");
        if (new Set(d.options.map((o) => o.toLowerCase())).size !== d.options.length) {
            issues.push("Options must be different from each other");
        }
        if (correctIndex === null && !issues.some((i) => i.startsWith("Answer "))) {
            issues.push("The correct answer is not marked");
        }
        return { text: d.text, options: d.options, correctIndex, issues };
    });
}
