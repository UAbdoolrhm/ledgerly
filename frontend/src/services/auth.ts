import { apiFetch } from "./client";
import type { AuthMe, LoginInput, RegisterInput, User } from "@/types/api";

/** Auth endpoints (PRD §7.3). Session lives in an httpOnly cookie. */
export const authService = {
  async register(input: RegisterInput): Promise<AuthMe> {
    return apiFetch<AuthMe>("/auth/register", { method: "POST", body: input });
  },

  async login(input: LoginInput): Promise<AuthMe> {
    return apiFetch<AuthMe>("/auth/login", { method: "POST", body: input });
  },

  async logout(): Promise<void> {
    await apiFetch<void>("/auth/logout", { method: "POST", quiet: true });
  },

  async me(): Promise<AuthMe | null> {
    try {
      return await apiFetch<AuthMe>("/auth/me", { quiet: true });
    } catch (error) {
      // 401 = not signed in; anything else propagates for the caller to surface.
      if (error && typeof error === "object" && "status" in error && (error as { status: number }).status === 401) {
        return null;
      }
      throw error;
    }
  },

  async forgotPassword(email: string): Promise<{ message?: string }> {
    return apiFetch("/auth/forgot-password", { method: "POST", body: { email } });
  },

  async resetPassword(input: { token: string; password: string }): Promise<{ message?: string }> {
    return apiFetch("/auth/reset-password", { method: "POST", body: input });
  },

  async changePassword(input: { current_password: string; new_password: string }): Promise<void> {
    await apiFetch("/auth/change-password", { method: "POST", body: input });
  },

  async updateProfile(input: { full_name?: string; phone_number?: string | null }): Promise<User> {
    return apiFetch<User>("/auth/profile", { method: "PATCH", body: input });
  },
};
