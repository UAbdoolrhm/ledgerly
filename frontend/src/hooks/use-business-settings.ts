"use client";

import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { businessService } from "@/services/businesses";
import type { BusinessSettings } from "@/types/api";

export const BUSINESS_SETTINGS_KEY = ["business-settings"] as const;

/**
 * Business settings (receipt preferences, default payment method,
 * low-stock alerts, notification preferences — PRD §7.4 / Screen 12).
 * `null` means the settings row doesn't exist yet (404).
 */
export function useBusinessSettings(enabled = true) {
  const queryClient = useQueryClient();

  const query = useQuery({
    queryKey: BUSINESS_SETTINGS_KEY,
    queryFn: () => businessService.settings(),
    enabled,
    staleTime: 60_000,
    retry: false,
  });

  const update = React.useCallback(
    async (patch: Partial<BusinessSettings>): Promise<BusinessSettings> => {
      const next = await businessService.updateSettings(patch);
      queryClient.setQueryData(BUSINESS_SETTINGS_KEY, next);
      return next;
    },
    [queryClient],
  );

  return {
    settings: query.data ?? null,
    isLoading: query.isLoading,
    isError: query.isError,
    update,
    refetch: query.refetch,
  };
}
