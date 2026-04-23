import type { AuthUser } from "../auth/AuthService";

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

export {};
