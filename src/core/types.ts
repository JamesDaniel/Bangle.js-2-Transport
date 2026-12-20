export const BLE_PREFIX = "BLE";
export const CHUNK_SIZE = 128;

export interface OpenFileMeta {
  flushedRecords: number;
  bufferedRecords: number;
}

export interface StorageMeta {
  totalMb: number;
  freeWritableMb: number;
  usedMb: number;
  garbageMb: number;
  freeAfterCompactMb: number;
  openFiles: Record<string, OpenFileMeta>;
}

export interface StorageDB {
  deleteFiles(filenames: string[]): number;
  loadListOfAllFiles(): void;
  listSyncableFiles(): string[];
  getStorageMeta(): StorageMeta;
  compactStorage(): void;
}

export interface BioAPI {
  start(): void;
  stop(): void;
}

export interface BLE {
  /** Streams multiple StorageFiles back-to-back as one concatenated NUS stream. */
  sendFiles(filenames: string[]): void;
  /** Deletes one or more closed 0db files via `DB.deleteFiles` and prints `BLE:DEL:<count>`. */
  delete(filenames: string | string[]): void;
  /** Scans flash via `DB.loadListOfAllFiles` and prints `BLE:LOADED`. */
  loadListOfAllFiles(): void;
  /** Streams closed 0db filenames from `DB.listSyncableFiles` framed by `BLE:FILES:BEGIN:<count>` / `BLE:FILES:END`. */
  listSyncableFiles(): void;
  /** Queries `DB.getStorageMeta` and prints `BLE:META:<json>`. */
  getStorageMeta(): void;
  /** Compacts flash via `DB.compactStorage` and prints `BLE:COMPACTED`. */
  compactStorage(): void;
  /** Starts biometric sensors via `BIO.start` and prints `BLE:BIO:STARTED`. */
  startBio(): void;
  /** Stops biometric sensors via `BIO.stop` and prints `BLE:BIO:STOPPED`. */
  stopBio(): void;
  /** Keeps the LCD backlight on (disabling timeouts) and prints `BLE:LIGHT:ON`. */
  lightOn(): void;
  /** Restores saved LCD timeouts, turns the backlight off, and prints `BLE:LIGHT:OFF`. */
  lightOff(): void;
  /** Sets the watch clock to `epochSeconds` (Unix seconds) and prints `BLE:TIME:SET`. */
  setTime(epochSeconds: number): void;
}
