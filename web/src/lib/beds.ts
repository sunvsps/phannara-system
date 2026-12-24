import type { Bed, Day, Job } from '../types';

export interface BedRow extends Bed { jobs: Job[]; current?: Job; next?: Job }
export const bedRows = (d: Day): BedRow[] => d.beds.map((b) => {
  const jobs = d.jobs.filter((j) => j.bed_id === b.id);
  return { ...b, jobs, current: jobs.find((j) => j.status === 'in'), next: jobs.find((j) => j.status === 'pend') };
});
