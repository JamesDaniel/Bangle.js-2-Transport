# banglejs2-transport (`ble`)

Generic BLE NUS file transport service for Bangle.js 2 apps. Exposes `global.BLE` from `ble.boot.js`.

## API (`global.BLE`)

```ts
interface BLE {
  sendFile(filename: string): void;
  sendFiles(filenames: string[]): void;
  delete(filenames: string | string[]): void;
}
```

- `BLE.sendFile(filename)` — Streams a single `StorageFile` over BLE NUS in 128-byte chunks.
- `BLE.sendFiles(filenames)` — Streams all non-empty `StorageFile`s in `filenames` back-to-back as one concatenated NUS stream.
- `BLE.delete(filenames)` — Erases one or more `StorageFile`s (or regular `Storage` files) from flash and responds with the number of files deleted.

## Wire Protocol

| Call | Start Frame | Body | End / Error Frames |
|---|---|---|---|
| `BLE.sendFile(name)` | `BLE:BEGIN:<size>` | Raw file bytes | `BLE:EOF` · `BLE:SKIP` (missing/0-byte) · `BLE:ERR:<msg>` |
| `BLE.sendFiles(names)` | `BLE:STREAM:BEGIN:<totalBytes>` | Concatenated file bytes | `BLE:STREAM:END` · `BLE:ERR:<msg>` |
| `BLE.delete(names)` | — | — | `BLE:DEL:<count>` · `BLE:ERR:<msg>` |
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
