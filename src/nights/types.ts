export interface Night {
  id: number;
  title: string;
  /** ISO 8601 */
  startsAt: string;
  notes: string;
  chosenItem: string | null;
}

export interface Candidate {
  /** `${source}:${kind}:${id}` */
  ref: string;
  title: string;
  poster?: string;
}

export interface Vote {
  guest: string;
  ref: string;
}
