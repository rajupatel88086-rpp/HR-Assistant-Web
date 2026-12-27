import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { AppStore } from './types';
import { createInitialState, SEED_VERSION } from '../data/seed';
import { STORE_KEY } from './helpers';
import { createAuthSlice } from './authSlice';
import { createPeopleSlice } from './peopleSlice';
import { createTimeSlice } from './timeSlice';
import { createPaySlice } from './paySlice';
import { createTalentSlice } from './talentSlice';
import { createGrowSlice } from './growSlice';
import { createEngageSlice } from './engageSlice';

export const useAppStore = create<AppStore>()(
  persist(
    (set, get, store) => ({
      ...createInitialState(),
      ...createAuthSlice(set, get, store),
      ...createPeopleSlice(set, get, store),
      ...createTimeSlice(set, get, store),
      ...createPaySlice(set, get, store),
      ...createTalentSlice(set, get, store),
      ...createGrowSlice(set, get, store),
      ...createEngageSlice(set, get, store),
    }),
    {
      name: STORE_KEY,
      version: SEED_VERSION,
      partialize: (state) =>
        Object.fromEntries(Object.entries(state).filter(([, value]) => typeof value !== 'function')) as unknown as AppStore,
      migrate: (persistedState, version) =>
        version === SEED_VERSION ? (persistedState as AppStore) : (createInitialState() as unknown as AppStore),
    }
  )
);

export type { AppStore } from './types';
