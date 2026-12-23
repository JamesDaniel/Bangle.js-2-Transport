import {
  compactStorage,
  deleteFiles,
  flushAll,
  getStorageMeta,
  getSystemInfo,
  lightOff,
  lightOn,
  listSyncableFiles,
  loadListOfAllFiles,
  resetTransport,
  sendFiles,
  setTime,
  startBio,
  stopBio,
} from "./transport/transport";
import { BLE } from "./core/types";

const ble: BLE = {
  sendFiles,
  delete: deleteFiles,
  loadListOfAllFiles,
  listSyncableFiles,
  getStorageMeta,
  getSystemInfo,
  flushAll,
  compactStorage,
  startBio,
  stopBio,
  lightOn,
  lightOff,
  setTime,
};

function teardown(): void {
  resetTransport();
  (E as unknown as { removeListener: (e: string, fn: () => void) => void }).removeListener(
    "kill",
    teardown,
  );
  if (
    typeof NRF !== "undefined" &&
    typeof (NRF as unknown as { removeListener?: unknown }).removeListener === "function"
  ) {
    (NRF as unknown as { removeListener: (e: string, fn: () => void) => void }).removeListener(
      "disconnect",
      resetTransport,
    );
  }
}

function init(): void {
  const prev = (global as unknown as { __bleTeardown?: () => void }).__bleTeardown;
  if (typeof prev === "function") {
    try {
      prev();
    } catch (_e) {
      // Ignore stale flash-mapped teardown from a replaced boot file
    }
  }
  (global as unknown as { __bleTeardown?: () => void }).__bleTeardown = teardown;
  (global as unknown as { BLE: BLE }).BLE = ble;

  E.on("kill", teardown);
  if (typeof NRF !== "undefined") {
    NRF.on("disconnect", resetTransport);
  }
}

init();
