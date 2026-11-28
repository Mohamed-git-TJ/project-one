"use client";

import { createContext, useContext } from "react";
import type { ReactNode } from "react";
import { useQuery, useConvexAuth } from "convex/react";

import { api } from "../convex/_generated/api";
import { DEFAULT_SETTINGS, type Settings } from "../lib/settings";

const SettingsContext = createContext<Settings>(DEFAULT_SETTINGS);

export function useSettings() {
  return useContext(SettingsContext);
}

export default function SettingsProvider({
  children,
}: {
  children: ReactNode;
}) {
  const { isAuthenticated } = useConvexAuth();

  const savedSettings = useQuery(
    api.settings.get,
    isAuthenticated ? {} : "skip",
  );

  const settings = savedSettings ?? DEFAULT_SETTINGS;

  return (
    <SettingsContext.Provider value={settings}>
      <div
        className="contents"
        data-coloured-headers={settings.colouredHeaders}
        data-display-density={settings.displayDensity}
      >
        {children}
      </div>
    </SettingsContext.Provider>
  );
}
