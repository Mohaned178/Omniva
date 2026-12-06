/** A copy of the database as it was at a past moment, to be thrown away once checked. */
export interface RestoredDatabase {
  readonly connectionString: string;
  discard(): Promise<void>;
}

/** Restores the database to a past moment in a branch of its own: Neon's, in a deployment. */
export interface DatabaseBranches {
  restoredTo(point: Date): Promise<RestoredDatabase>;
}
