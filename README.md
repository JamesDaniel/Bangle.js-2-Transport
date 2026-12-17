# banglejs2-transport (`ble`)

Generic BLE NUS file transport service for Bangle.js 2 apps. Exposes `global.BLE` from `ble.boot.js`.

## API (`global.BLE`)

```ts
interface BLE {
  sendFiles(filenames: string[]): void;
  delete(filenames: string | string[]): void;
  loadListOfAllFiles(): void;
  listSyncableFiles(): void;
  getStorageMeta(): void;
  compactStorage(): void;
  startBio(): void;
  stopBio(): void;
}
```

- `BLE.sendFiles(filenames)` — Streams all non-empty `StorageFile`s in `filenames` back-to-back as one concatenated NUS stream.
- `BLE.delete(filenames)` — Delegates deleting closed `0db` files to `DB.deleteFiles` and responds with the number of files deleted.
- `BLE.loadListOfAllFiles()` — Delegates scanning flash for all `0db` files to `DB.loadListOfAllFiles`.
- `BLE.listSyncableFiles()` — Streams closed `0db` filenames from `DB.listSyncableFiles` (in-memory, chunked for BLE TX flow control).
- `BLE.getStorageMeta()` — Queries `DB.getStorageMeta` and responds with JSON storage stats in MB.
- `BLE.compactStorage()` — Delegates flash compaction to `DB.compactStorage`.
- `BLE.startBio()` — Starts biometric sensors via `BIO.start`.
- `BLE.stopBio()` — Stops biometric sensors via `BIO.stop`.

## Wire Protocol

| Call | Start Frame | Body | End / Error Frames |
|---|---|---|---|
| `BLE.sendFiles(names)` | `BLE:STREAM:BEGIN` | Concatenated file bytes | `BLE:STREAM:END` · `BLE:ERR:<msg>` |
| `BLE.delete(names)` | — | — | `BLE:DEL:<count>` · `BLE:ERR:<msg>` |
| `BLE.loadListOfAllFiles()` | — | — | `BLE:LOADED` · `BLE:ERR:<msg>` |
| `BLE.listSyncableFiles()` | `BLE:FILES:BEGIN:<count>` | One filename per line | `BLE:FILES:END` · `BLE:ERR:<msg>` |
| `BLE.getStorageMeta()` | — | — | `BLE:META:<json>` · `BLE:ERR:<msg>` |
| `BLE.compactStorage()` | — | — | `BLE:COMPACTED` · `BLE:ERR:<msg>` |
| `BLE.startBio()` | — | — | `BLE:BIO:STARTED` · `BLE:ERR:<msg>` |
| `BLE.stopBio()` | — | — | `BLE:BIO:STOPPED` · `BLE:ERR:<msg>` |
| Overlapping call while active | — | — | `BLE:ERR:busy` |

Transfer state resets automatically on completion, error, or `NRF` disconnect.

## Build

```bash
npm install
npm run package
```

Outputs `dist/ble.boot.js` and `dist/ble.info`.

## Uploading / Updating on Bangle.js 2

1. Stop running apps and clear RAM:
   ```js
   reset()
   ```
2. Upload the new `dist/ble.boot.js` (and `dist/ble.info` if changed) to Storage.
3. Rebuild `.boot0` without executing the old `.boot0`, then boot cleanly:
   ```js
   eval(require("Storage").read("bootupdate.js"));load()
   ```
