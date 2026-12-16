export const BLE_PREFIX = "BLE";
export const CHUNK_SIZE = 128;

export interface BLE {
  /** Streams a single StorageFile over BLE NUS. */
  sendFile(filename: string): void;
  /** Streams multiple StorageFiles back-to-back as one concatenated NUS stream. */
  sendFiles(filenames: string[]): void;
  /** Erases one or more StorageFiles (or regular Storage files) and prints `BLE:DEL:<count>`. */
  delete(filenames: string | string[]): void;
}
