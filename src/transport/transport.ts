import { BioAPI, BLE_PREFIX, CHUNK_SIZE, StorageDB, SystemInfo } from "../core/types";

let busy = false;
let transferId = 0;
let savedBacklightTimeout: number | null = null;

function setBusy(active: boolean): void {
  if (busy === active) return;
  busy = active;
  (global as unknown as { __bleBusy?: boolean }).__bleBusy = active;
  (Bangle as unknown as { emit: (e: string, v: boolean) => void }).emit("ble:busy", active);
}

function getDB(): StorageDB | undefined {
  const db = (global as unknown as { DB?: StorageDB }).DB;
  if (!db) {
    Bluetooth.println(`${BLE_PREFIX}:ERR:DB unavailable`);
  }
  return db;
}

function getBio(): BioAPI | undefined {
  const bio = (global as unknown as { BIO?: BioAPI }).BIO;
  if (!bio) {
    Bluetooth.println(`${BLE_PREFIX}:ERR:BIO unavailable`);
  }
  return bio;
}

/**
 * Clears active transfer state and invalidates any in-flight pipe callbacks
 * (called on BLE disconnect or boot teardown).
 */
export function resetTransport(): void {
  setBusy(false);
  transferId++;
}

/**
 * Streams all StorageFiles in `filenames` back-to-back as one raw stream:
 * `BLE:STREAM:BEGIN`, raw bytes, `BLE:STREAM:END`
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

  setBusy(true);
  const myId = ++transferId;
  Bluetooth.println(`${BLE_PREFIX}:STREAM:BEGIN`);

  const pipeNext = (i: number): void => {
    if (transferId !== myId) return;
    if (i >= filenames.length) {
      setBusy(false);
      Bluetooth.println(`${BLE_PREFIX}:STREAM:END`);
      return;
    }
    const name = filenames[i];
    if (!name || typeof name !== "string") {
      pipeNext(i + 1);
      return;
    }
    try {
      const f = require("Storage").open(name, "r");
      // Native pipe handles BLE TX flow control.
      f.pipe(Bluetooth, {
        chunkSize: CHUNK_SIZE,
        end: false,
        complete: () => pipeNext(i + 1),
      });
    } catch (e) {
      if (transferId === myId) setBusy(false);
      Bluetooth.println(`${BLE_PREFIX}:ERR:${e}`);
    }
  };
  pipeNext(0);
}

/**
 * Deletes one or more closed 0db files via `DB.deleteFiles` and prints `BLE:DEL:<count>`
 * (or `BLE:ERR:<msg>` on error).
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

  const db = getDB();
  if (!db) return;

  setBusy(true);
  try {
    const deleted = db.deleteFiles(list);
    setBusy(false);
    Bluetooth.println(`${BLE_PREFIX}:DEL:${deleted}`);
  } catch (e) {
    setBusy(false);
    Bluetooth.println(`${BLE_PREFIX}:ERR:${e}`);
  }
}

/**
 * Refreshes `DB`'s in-memory list of all 0db files from flash and prints `BLE:LOADED`
 * (or `BLE:ERR:<msg>` on error).
 */
export function loadListOfAllFiles(): void {
  if (busy) {
    Bluetooth.println(`${BLE_PREFIX}:ERR:busy`);
    return;
  }

  const db = getDB();
  if (!db) return;

  setBusy(true);
  try {
    db.loadListOfAllFiles();
    setBusy(false);
    Bluetooth.println(`${BLE_PREFIX}:LOADED`);
  } catch (e) {
    setBusy(false);
    Bluetooth.println(`${BLE_PREFIX}:ERR:${e}`);
  }
}

/**
 * Streams closed 0db filenames from `DB.listSyncableFiles`:
 * `BLE:FILES:BEGIN:<count>`, one filename per line (chunked for BLE TX flow control),
 * `BLE:FILES:END` (or `BLE:ERR:<msg>` on error).
 */
export function listSyncableFiles(): void {
  if (busy) {
    Bluetooth.println(`${BLE_PREFIX}:ERR:busy`);
    return;
  }

  const db = getDB();
  if (!db) return;

  setBusy(true);
  const myId = ++transferId;
  try {
    const list = db.listSyncableFiles();
    Bluetooth.println(`${BLE_PREFIX}:FILES:BEGIN:${list.length}`);

    if (list.length === 0) {
      setBusy(false);
      Bluetooth.println(`${BLE_PREFIX}:FILES:END`);
      return;
    }

    let idx = 0;
    const source = {
      read(n: number): string | undefined {
        if (transferId !== myId || idx >= list.length) return undefined;
        let chunk = `${list[idx++]}\n`;
        while (idx < list.length && chunk.length + list[idx].length + 1 <= n) {
          chunk += `${list[idx++]}\n`;
        }
        return chunk;
      },
    };
    // Native E.pipe handles BLE TX flow control.
    E.pipe(source, Bluetooth, {
      chunkSize: CHUNK_SIZE,
      end: false,
      complete: () => {
        if (transferId !== myId) return;
        setBusy(false);
        Bluetooth.println(`${BLE_PREFIX}:FILES:END`);
      },
    });
  } catch (e) {
    if (transferId === myId) setBusy(false);
    Bluetooth.println(`${BLE_PREFIX}:ERR:${e}`);
  }
}

/**
 * Queries `DB.getStorageMeta` and prints `BLE:META:<json>` (or `BLE:ERR:<msg>` on error).
 */
export function getStorageMeta(): void {
  if (busy) {
    Bluetooth.println(`${BLE_PREFIX}:ERR:busy`);
    return;
  }

  const db = getDB();
  if (!db) return;

  setBusy(true);
  try {
    const meta = db.getStorageMeta();
    setBusy(false);
    Bluetooth.println(`${BLE_PREFIX}:META:${JSON.stringify(meta)}`);
  } catch (e) {
    setBusy(false);
    Bluetooth.println(`${BLE_PREFIX}:ERR:${e}`);
  }
}

/**
 * Queries battery level, charging state, and hardware sensor power states,
 * printing `BLE:SYSINFO:<json>` (or `BLE:ERR:<msg>` on error).
 */
export function getSystemInfo(): void {
  if (busy) {
    Bluetooth.println(`${BLE_PREFIX}:ERR:busy`);
    return;
  }

  setBusy(true);
  try {
    const bio = (global as unknown as { BIO?: BioAPI }).BIO;
    const info: SystemInfo = {
      battery: E.getBattery(),
      charging: Bangle.isCharging(),
      sensors: {
        hrm: Bangle.isHRMOn(),
        gps: Bangle.isGPSOn(),
        compass: Bangle.isCompassOn(),
        barometer: Bangle.isBarometerOn(),
        lcd: Bangle.isLCDOn(),
        backlight: Bangle.isBacklightOn(),
      },
    };
    if (bio && typeof bio.getStatus === "function") {
      info.bio = bio.getStatus();
    }
    setBusy(false);
    Bluetooth.println(`${BLE_PREFIX}:SYSINFO:${JSON.stringify(info)}`);
  } catch (e) {
    setBusy(false);
    Bluetooth.println(`${BLE_PREFIX}:ERR:${e}`);
  }
}

/**
 * Flushes all buffered records across active streams to flash via `DB.flushAll`,
 * rotates non-empty files so they become syncable, and prints `BLE:FLUSHED:<count>`.
 */
export function flushAll(): void {
  if (busy) {
    Bluetooth.println(`${BLE_PREFIX}:ERR:busy`);
    return;
  }

  const db = getDB();
  if (!db) return;

  setBusy(true);
  try {
    const closed = db.flushAll();
    setBusy(false);
    Bluetooth.println(`${BLE_PREFIX}:FLUSHED:${closed}`);
  } catch (e) {
    setBusy(false);
    Bluetooth.println(`${BLE_PREFIX}:ERR:${e}`);
  }
}

/**
 * Compacts flash storage from RAM (since `Storage.compact()` moves `.boot0` in flash and
 * invalidates flash-mapped JS functions), prints `BLE:COMPACTED`, then reloads the watch
 * via `load()` so `.boot0` (`0db`, `bio`, `ble`) re-initializes from its new flash addresses.
 */
export function compactStorage(): void {
  if (busy) {
    Bluetooth.println(`${BLE_PREFIX}:ERR:busy`);
    return;
  }

  setBusy(true);
  // Build the script via Array.join so Espruino allocates it in RAM rather than flash.
  // Clear timers before compacting so no flash-mapped widget/clock timer fires before load().
  const ramScript = [
    "try{",
    "clearInterval();clearTimeout();",
    'require("Storage").compact();',
    `Bluetooth.println("${BLE_PREFIX}:COMPACTED");`,
    "setTimeout(load,200);",
    "}catch(e){",
    `Bluetooth.println("${BLE_PREFIX}:ERR:"+e);`,
    "}",
  ].join("");
  setTimeout(ramScript as unknown as () => void, 50);
}

/**
 * Starts biometric sensors via `BIO.start` and prints `BLE:BIO:STARTED`
 * (or `BLE:ERR:<msg>` on error).
 */
export function startBio(): void {
  if (busy) {
    Bluetooth.println(`${BLE_PREFIX}:ERR:busy`);
    return;
  }

  const bio = getBio();
  if (!bio) return;

  setBusy(true);
  try {
    bio.start();
    setBusy(false);
    Bluetooth.println(`${BLE_PREFIX}:BIO:STARTED`);
  } catch (e) {
    setBusy(false);
    Bluetooth.println(`${BLE_PREFIX}:ERR:${e}`);
  }
}

/**
 * Stops biometric sensors via `BIO.stop` and prints `BLE:BIO:STOPPED`
 * (or `BLE:ERR:<msg>` on error).
 */
export function stopBio(): void {
  if (busy) {
    Bluetooth.println(`${BLE_PREFIX}:ERR:busy`);
    return;
  }

  const bio = getBio();
  if (!bio) return;

  setBusy(true);
  try {
    bio.stop();
    setBusy(false);
    Bluetooth.println(`${BLE_PREFIX}:BIO:STOPPED`);
  } catch (e) {
    setBusy(false);
    Bluetooth.println(`${BLE_PREFIX}:ERR:${e}`);
  }
}

/**
 * Turns the Bangle.js 2 backlight on and disables the backlight timeout so it stays on
 * until `lightOff()` is called (preserving the watch's configured brightness and LCD state).
 * Prints `BLE:LIGHT:ON` (or `BLE:ERR:<msg>` on error).
 */
export function lightOn(): void {
  if (busy) {
    Bluetooth.println(`${BLE_PREFIX}:ERR:busy`);
    return;
  }

  setBusy(true);
  try {
    if (savedBacklightTimeout === null) {
      savedBacklightTimeout = Bangle.getOptions().backlightTimeout;
    }
    Bangle.setOptions({ backlightTimeout: 0 });
    Bangle.setBacklight(1);
    setBusy(false);
    Bluetooth.println(`${BLE_PREFIX}:LIGHT:ON`);
  } catch (e) {
    setBusy(false);
    Bluetooth.println(`${BLE_PREFIX}:ERR:${e}`);
  }
}

/**
 * Restores the previously saved backlight timeout (if any) and turns only the backlight off,
 * leaving the LCD contents visible.
 * Prints `BLE:LIGHT:OFF` (or `BLE:ERR:<msg>` on error).
 */
export function lightOff(): void {
  if (busy) {
    Bluetooth.println(`${BLE_PREFIX}:ERR:busy`);
    return;
  }

  setBusy(true);
  try {
    if (savedBacklightTimeout !== null) {
      Bangle.setOptions({ backlightTimeout: savedBacklightTimeout });
      savedBacklightTimeout = null;
    }
    Bangle.setBacklight(0);
    setBusy(false);
    Bluetooth.println(`${BLE_PREFIX}:LIGHT:OFF`);
  } catch (e) {
    setBusy(false);
    Bluetooth.println(`${BLE_PREFIX}:ERR:${e}`);
  }
}

/**
 * Sets the Bangle.js 2 system clock to `epochSeconds` (Unix timestamp in seconds)
 * and prints `BLE:TIME:SET` (or `BLE:ERR:<msg>` on error).
 */
export function setTime(epochSeconds: number): void {
  if (busy) {
    Bluetooth.println(`${BLE_PREFIX}:ERR:busy`);
    return;
  }
  if (typeof epochSeconds !== "number" || !isFinite(epochSeconds) || epochSeconds <= 0) {
    Bluetooth.println(`${BLE_PREFIX}:ERR:invalid time`);
    return;
  }

  setBusy(true);
  try {
    (global as unknown as { setTime: (t: number) => void }).setTime(epochSeconds);
    setBusy(false);
    Bluetooth.println(`${BLE_PREFIX}:TIME:SET`);
  } catch (e) {
    setBusy(false);
    Bluetooth.println(`${BLE_PREFIX}:ERR:${e}`);
  }
}
