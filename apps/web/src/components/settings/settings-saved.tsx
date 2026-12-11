'use client';

import { createContext, useContext } from 'react';

interface SettingsSaved {
  readonly isSaved: boolean;
  readonly isError: boolean;
}

const SettingsSavedContext = createContext<SettingsSaved>({ isSaved: false, isError: false });

/** What came of the last save, for the save row at the end of the settings form. */
export const SettingsSavedProvider = SettingsSavedContext.Provider;

export function useSettingsSaved(): SettingsSaved {
  return useContext(SettingsSavedContext);
}
