type BleGlobal = typeof global & {
  __bleBusy?: boolean;
};

type BangleExt = typeof Bangle & {
  on: (event: string, cb: (val: boolean) => void) => void;
};

const WIDGET_WIDTH = 20;
const BLINK_MS = 350;

let active = !!(global as BleGlobal).__bleBusy;
let blinkOn = active;
let blinkTimer: IntervalId | undefined;
let minFlashUntil = 0;

function drawExchangeIcon(x: number, y: number): void {
  g.setColor("#08f");
  // Up arrow (left)
  g.fillPoly([
    x + 6, y + 4,
    x + 2, y + 9,
    x + 10, y + 9,
  ]);
  g.fillRect(x + 5, y + 9, x + 7, y + 18);

  // Down arrow (right)
  g.fillRect(x + 13, y + 6, x + 15, y + 15);
  g.fillPoly([
    x + 14, y + 20,
    x + 10, y + 15,
    x + 18, y + 15,
  ]);
}

function draw(this: Widget): void {
  const x = this.x || 0;
  const y = this.y || 0;
  const width = this.width || WIDGET_WIDTH;

  g.reset();
  g.clearRect(x, y, x + width - 1, y + 23);

  if (blinkOn) {
    drawExchangeIcon(x, y);
  }
}

function redraw(): void {
  const w = WIDGETS["ble"];
  if (w && Bangle.isLCDOn()) {
    w.draw(w);
    g.flip();
  }
}

function stopBlink(): void {
  if (blinkTimer !== undefined) {
    clearInterval(blinkTimer);
    blinkTimer = undefined;
  }
  if (blinkOn) {
    blinkOn = false;
    redraw();
  }
}

function startBlink(): void {
  if (blinkTimer !== undefined) return;
  blinkOn = true;
  redraw();
  blinkTimer = setInterval(() => {
    if (!active && Date.now() >= minFlashUntil) {
      stopBlink();
      return;
    }
    blinkOn = !blinkOn;
    redraw();
  }, BLINK_MS);
}

function onBusy(isBusy: boolean): void {
  active = !!isBusy;
  if (active) {
    // Keep at least one visible pulse even for very fast commands.
    minFlashUntil = Date.now() + BLINK_MS;
    startBlink();
  } else if (Date.now() >= minFlashUntil) {
    stopBlink();
  }
}

WIDGETS["ble"] = {
  area: "tr",
  width: WIDGET_WIDTH,
  draw,
};

(Bangle as BangleExt).on("ble:busy", onBusy);
(Bangle as BangleExt).on("lcdPower", (on: boolean) => {
  if (on) redraw();
});

if (active) {
  startBlink();
}
