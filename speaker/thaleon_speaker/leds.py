"""The light ring on the ReSpeaker XVF3800 (12 colour LEDs), like Alexa's.

  idle       off
  listening  Paul2 blue, with a brighter light pointing at the person talking
  thinking   a blue light spinning around
  speaking   slow blue pulse
  call       green pulse (ringing: green spinning)
  alarm      amber pulse
  error      red flash

The ring is driven over USB with the board's vendor control requests (the same ones Seeed's
xvf_host tool uses). Without the board, or without permission to use it, everything here quietly
does nothing.
"""
import logging
import struct
import threading
import time

log = logging.getLogger("thaleon")

VID, PID = 0x2886, 0x001A
RESID = 20
CMD = {"effect": 12, "brightness": 13, "gamma": 14, "speed": 15, "color": 16, "doa_color": 17, "ring": 19}
OFF, BREATH, RAINBOW, SINGLE, DOA, RING = 0, 1, 2, 3, 4, 5

BLUE = 0x2B5CFF       # Paul2 blue
LIGHT_BLUE = 0x9AB4FF
GREEN = 0x1FC45A
AMBER = 0xFF9A1F
RED = 0xFF2A2A


def _dim(color, f):
    r, g, b = (color >> 16) & 255, (color >> 8) & 255, color & 255
    return (int(r * f) << 16) | (int(g * f) << 8) | int(b * f)


class Ring:
    def __init__(self):
        self.dev = None
        self.lock = threading.Lock()
        self.state = None
        self.spin = None            # (stop event, thread) of a running spinner
        try:
            import usb.core
            self.dev = usb.core.find(idVendor=VID, idProduct=PID)
            if self.dev is not None:
                self._write("gamma", "B", [1])
                self.set("idle")
        except Exception as e:      # no pyusb, no board, or no permission
            log.info("Light ring not available (%s)", e.__class__.__name__)
            self.dev = None

    @property
    def available(self):
        return self.dev is not None

    def _write(self, name, fmt, values):
        import usb.util
        payload = b"".join(struct.pack("<" + fmt, v) for v in values)
        self.dev.ctrl_transfer(usb.util.CTRL_OUT | usb.util.CTRL_TYPE_VENDOR | usb.util.CTRL_RECIPIENT_DEVICE,
                               0, CMD[name], RESID, payload, 1000)

    def _stop_spin(self):
        if self.spin:
            self.spin[0].set()
            self.spin[1].join(1)
            self.spin = None

    def _spinner(self, color, period=1.0):
        stop = threading.Event()

        def run():
            i = 0
            tail = [1.0, 0.45, 0.18, 0.06]
            while not stop.is_set():
                ring = [0] * 12
                for k, f in enumerate(tail):
                    ring[(i - k) % 12] = _dim(color, f)
                try:
                    with self.lock:
                        self._write("ring", "I", ring)
                except Exception:
                    return
                i = (i + 1) % 12
                stop.wait(period / 12)
        t = threading.Thread(target=run, daemon=True)
        t.start()
        self.spin = (stop, t)

    def set(self, state):
        """state: idle, listening, thinking, speaking, call, ringing, alarm, error."""
        if not self.dev or state == self.state:
            return
        self.state = state
        try:
            self._stop_spin()
            with self.lock:
                if state == "idle":
                    self._write("effect", "B", [OFF])
                elif state == "listening":
                    self._write("doa_color", "I", [_dim(BLUE, 0.6), LIGHT_BLUE])
                    self._write("effect", "B", [DOA])
                elif state == "speaking":
                    self._write("color", "I", [BLUE])
                    self._write("speed", "B", [2])
                    self._write("brightness", "B", [200])
                    self._write("effect", "B", [BREATH])
                elif state in ("call", "alarm"):
                    self._write("color", "I", [GREEN if state == "call" else AMBER])
                    self._write("speed", "B", [1])
                    self._write("brightness", "B", [160])
                    self._write("effect", "B", [BREATH])
                elif state == "error":
                    self._write("color", "I", [RED])
                    self._write("effect", "B", [SINGLE])
                elif state in ("thinking", "ringing"):
                    self._write("effect", "B", [RING])
            if state == "thinking":
                self._spinner(BLUE, 1.0)
            elif state == "ringing":
                self._spinner(GREEN, 0.8)
        except Exception as e:
            log.info("Light ring error: %s", e)

    def flash_error(self):
        self.set("error")
        threading.Timer(1.2, lambda: self.set("idle") if self.state == "error" else None).start()


class NoRing:
    available = False

    def set(self, state):
        pass

    def flash_error(self):
        pass
