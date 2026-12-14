import "@fastify/jwt";
import type { FastifyInstance } from "fastify";
import type { JwtPayload } from "../modules/auth/auth.types.js";
import { randomUUID } from "node:crypto";
import { 
    AuthUser, 
    AccessToken, 
    PasswordChangeToken,
    AccessTokenPayload,
 } from "../modules/auth/auth.types.js";



export class JwtService {
    constructor(private readonly app: FastifyInstance) {}


    signAccessToken(user: Pick<AuthUser, "id" | "role">):string {
        const payload:AccessTokenPayload = {
            sub: user.id,
            role: user.role,
            tokenType: "ACCESS",
            jti: randomUUID(),
        };
        return this.app.jwt.sign(payload, {
            expiresIn: "15m",
        });
    }

    signPasswordChangeToken(user: Pick<AuthUser, "id">):string {
        const payload:PasswordChangeToken ={
            sub: user.id,
            tokenType: "PASSWORD_CHANGE",
        };
        return this.app.jwt.sign(payload, {
            expiresIn: "5m",
        })
    }

    verifyAccessToken(token: string): AccessToken {
        const payload = this.app.jwt.verify<JwtPayload>(token);

        if (payload.tokenType !== "ACCESS") {
            throw new Error ("Invalid token type");
        }
        return payload;
}

    verifyPasswordChangeToken(token: string): PasswordChangeToken {
        const payload = this.app.jwt.verify<JwtPayload>(token);
        if (payload.tokenType !== "PASSWORD_CHANGE") {
            throw new Error("Invalid token type");
        }
        return payload;
    }
}