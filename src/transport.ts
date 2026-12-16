import { BLE_PREFIX, CHUNK_SIZE } from "./types";

let busy = false;
let transferId = 0;

/**
 * Clears active transfer state and invalidates any in-flight pipe callbacks
 * (called on BLE disconnect or boot teardown).
 */
export function resetTransport(): void {
  busy = false;
  transferId++;
}

/**
 * Streams a single StorageFile over BLE NUS:
 * `BLE:BEGIN:<size>`, raw bytes in 128-byte chunks, `BLE:EOF`
 * (or `BLE:SKIP` if missing/empty, `BLE:ERR:<msg>` on error).
 */
export function sendFile(filename: string): void {
  if (busy) {
    Bluetooth.println(`${BLE_PREFIX}:ERR:busy`);
    return;
  }
  if (!filename || typeof filename !== "string") {
    Bluetooth.println(`${BLE_PREFIX}:ERR:invalid filename`);
    return;
  }

  busy = true;
  const myId = ++transferId;
  try {
    const f = require("Storage").open(filename, "r");
    const size = f.getLength() || 0;
    if (size === 0) {
      busy = false;
      Bluetooth.println(`${BLE_PREFIX}:SKIP`);
      return;
    }

    Bluetooth.println(`${BLE_PREFIX}:BEGIN:${size}`);
    // Native pipe handles BLE TX flow control.
    f.pipe(Bluetooth, {
      chunkSize: CHUNK_SIZE,
      end: false,
      complete: () => {
        if (transferId !== myId) return;
        busy = false;
        Bluetooth.println(`${BLE_PREFIX}:EOF`);
      },
    });
  } catch (e) {
    if (transferId === myId) busy = false;
    Bluetooth.println(`${BLE_PREFIX}:ERR:${e}`);
  }
}

/**
 * Streams all non-empty StorageFiles in `filenames` back-to-back as one stream:
 * `BLE:STREAM:BEGIN:<totalBytes>`, raw bytes, `BLE:STREAM:END`
 * (or `BLE:ERR:<msg>` on error).
 */
export function sendFiles(filenames: string[]): void {
  if (busy) {
    Bluetooth.println(`${BLE_PREFIX}:ERR:busy`);
    return;
  }
  if (!filenames || !Array.isArray(filenames)) {
    Bluetooth.println(`${BLE_PREFIX}:ERR:invalid filenames`);
    return;
  }

  busy = true;
  const myId = ++transferId;
  try {
    const handles: StorageFile[] = [];
    let total = 0;
    for (let i = 0; i < filenames.length; i++) {
      const name = filenames[i];
      if (!name || typeof name !== "string") continue;
      const f = require("Storage").open(name, "r");
      const size = f.getLength() || 0;
      if (size > 0) {
        total += size;
        handles.push(f);
      }
    }

    Bluetooth.println(`${BLE_PREFIX}:STREAM:BEGIN:${total}`);

    const pipeNext = (i: number): void => {
      if (transferId !== myId) return;
      if (i >= handles.length) {
        busy = false;
        Bluetooth.println(`${BLE_PREFIX}:STREAM:END`);
        return;
      }
      // Native pipe handles BLE TX flow control.
      handles[i].pipe(Bluetooth, {
        chunkSize: CHUNK_SIZE,
        end: false,
        complete: () => pipeNext(i + 1),
      });
    };
    pipeNext(0);
  } catch (e) {
    if (transferId === myId) busy = false;
    Bluetooth.println(`${BLE_PREFIX}:ERR:${e}`);
  }
}

// TODO to be replaced by a function exposed from banglejs2_
function eraseStorageFile(filename: string): boolean {
  const storage = require("Storage");
  let erased = false;
  try {
    const f = storage.open(filename, "r");
    if (
      ((f.getLength() || 0) > 0 || storage.read(filename + String.fromCharCode(1)) !== undefined) &&
      typeof f.erase === "function"
    ) {
      f.erase();
      erased = true;
    }
  } catch (_e) {
    // Fall through to Storage.erase
  }
  if (!erased) {
    try {
      if (storage.read(filename) !== undefined) {
        storage.erase(filename);
        erased = true;
      }
    } catch (_e) {
      return false;
    }
  }
  return erased;
}

/**
 * Erases one or more StorageFiles (or regular Storage files) from flash and
 * prints `BLE:DEL:<count>` (or `BLE:ERR:<msg>` on error).
 */
export function deleteFiles(filenames: string | string[]): void {
  if (busy) {
    Bluetooth.println(`${BLE_PREFIX}:ERR:busy`);
    return;
  }

  let list: string[];
  if (typeof filenames === "string" && filenames.length > 0) {
    list = [filenames];
  } else if (Array.isArray(filenames)) {
    list = filenames;
  } else {
    Bluetooth.println(`${BLE_PREFIX}:ERR:invalid filenames`);
    return;
  }

  busy = true;
  try {
    let deleted = 0;
    for (let i = 0; i < list.length; i++) {
      const name = list[i];
      if (!name || typeof name !== "string") continue;
      if (eraseStorageFile(name)) deleted++;
    }
    busy = false;
    Bluetooth.println(`${BLE_PREFIX}:DEL:${deleted}`);
  } catch (e) {
    busy = false;
    Bluetooth.println(`${BLE_PREFIX}:ERR:${e}`);
  }
}
