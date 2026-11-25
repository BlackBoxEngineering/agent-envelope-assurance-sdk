export interface ChainEntry {
  readonly type: 'agentenvelope.assurance.chainEntry';
  readonly version: 1;
  readonly chainId: string;
  readonly height: number;
  readonly prev: string | null;
  readonly recordDigest: string | null;
}

export interface Checkpoint {
  readonly chainId: string;
  readonly height: number;
  readonly tip: string;
}

export interface EventInput {
  eventId: string;
  kind: string;
  observedAt: number;
  correlationId?: string | null;
  subjectDigest?: string | null;
  reasonCode?: string | null;
}

export interface EventRecord {
  event: Required<EventInput> & {
    type: 'agentenvelope.assurance.event';
    version: 1;
    chainId: string;
    reporterAddress: string;
  };
  signature: string;
}

export interface EventJournal {
  entries: ChainEntry[];
  records: EventRecord[];
}

export interface EventStore {
  read(): unknown;
  update(change: (current: unknown) => EventJournal): EventJournal | PromiseLike<EventJournal>;
}

export interface EventTrust {
  chainId: string;
  reporterAddress: string;
}

export function createGenesis(chainId: string): ChainEntry;
export function createNextEntry(previous: ChainEntry, recordDigest: string): ChainEntry;
export function checkpointFor(entry: ChainEntry): Checkpoint;
export function verifyChain(entries: unknown, expectedCheckpoint?: Checkpoint): boolean;
export function verifyEvent(record: unknown, trust: EventTrust): boolean;
export function verifyEventJournal(journal: unknown, trust: EventTrust & { checkpoint?: Checkpoint }): boolean;
export function createStorageEventStore(options: {
  storage: { getItem(key: string): string | null; setItem(key: string, value: string): void };
  key: string;
  withLock(work: () => EventJournal): EventJournal | PromiseLike<EventJournal>;
}): EventStore;
export function createEventRecorder(options: {
  chainId: string;
  reporterSeed: Uint8Array;
  store: EventStore;
}): {
  reporterAddress: string;
  record(event: EventInput): Promise<{ record: EventRecord; checkpoint: Checkpoint }>;
  read(options?: { checkpoint?: Checkpoint }): Promise<EventJournal>;
};
