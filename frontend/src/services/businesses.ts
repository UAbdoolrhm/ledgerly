import { apiFetch } from "./client";
import type {
  Business,
  BusinessMember,
  BusinessSettings,
  BusinessUpdateInput,
  CreateBusinessInput,
} from "@/types/api";

/** Business endpoints (PRD §7.4). */
export const businessService = {
  async list(): Promise<Business[]> {
    const res = await apiFetch<Business[] | { items: Business[] }>("/businesses");
    return Array.isArray(res) ? res : (res.items ?? []);
  },

  /**
   * Active business for the signed-in user.
   * Returns null when the user has no business yet (404 from the API).
   */
  async current(): Promise<Business | null> {
    try {
      return await apiFetch<Business>("/businesses/current", { quiet: true });
    } catch (error) {
      if (error && typeof error === "object" && "status" in error) {
        const status = (error as { status: number }).status;
        if (status === 404) return null;
      }
      throw error;
    }
  },

  async create(input: CreateBusinessInput): Promise<Business> {
    return apiFetch<Business>("/businesses", { method: "POST", body: input });
  },

  async update(input: BusinessUpdateInput): Promise<Business> {
    return apiFetch<Business>("/businesses/current", { method: "PATCH", body: input });
  },

  async settings(): Promise<BusinessSettings | null> {
    try {
      return await apiFetch<BusinessSettings>("/businesses/current/settings");
    } catch (error) {
      if (error && typeof error === "object" && "status" in error && (error as { status: number }).status === 404) {
        return null;
      }
      throw error;
    }
  },

  async updateSettings(input: Partial<BusinessSettings>): Promise<BusinessSettings> {
    return apiFetch<BusinessSettings>("/businesses/current/settings", {
      method: "PATCH",
      body: input,
    });
  },

  async members(): Promise<BusinessMember[]> {
    const res = await apiFetch<BusinessMember[] | { items: BusinessMember[] }>(
      "/businesses/current/members",
    );
    return Array.isArray(res) ? res : (res.items ?? []);
  },

  async inviteMember(input: { email: string; role: string }): Promise<BusinessMember> {
    return apiFetch<BusinessMember>("/businesses/current/invitations", {
      method: "POST",
      body: input,
    });
  },
};
