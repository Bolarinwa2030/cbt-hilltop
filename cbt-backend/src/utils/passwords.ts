import { randomInt } from "node:crypto";

/** lower-case, no spaces, hyphens or apostrophes (contract rule 6). */
export function normalizeSurname(value: string): string {
    return value.toLowerCase().replace(/[\s'‘’ʼ-]/g, "");
}

// No 0/O, 1/l/I look-alikes.
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";

export function generateTemporaryPassword(length = 10): string {
    let out = "";
    for (let i = 0; i < length; i++) out += ALPHABET[randomInt(ALPHABET.length)];
    return out;
}
