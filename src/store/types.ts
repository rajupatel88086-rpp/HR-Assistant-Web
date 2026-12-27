import type { AppState } from '../types';
import type { AuthSlice } from './authSlice';
import type { PeopleSlice } from './peopleSlice';
import type { TimeSlice } from './timeSlice';
import type { PaySlice } from './paySlice';
import type { TalentSlice } from './talentSlice';
import type { GrowSlice } from './growSlice';
import type { EngageSlice } from './engageSlice';

export type AppStore = AppState & AuthSlice & PeopleSlice & TimeSlice & PaySlice & TalentSlice & GrowSlice & EngageSlice;
