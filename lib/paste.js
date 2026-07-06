// Synthesize Ctrl+V into the currently focused window via a Clutter virtual
// keyboard device — the Wayland-safe equivalent of Maccy's CGEvent Cmd+V.
import Clutter from 'gi://Clutter';

let _seat = null;
let _vdev = null;

// shift=true sends Ctrl+Shift+V (terminals); otherwise Ctrl+V.
export function sendPaste(shift) {
    if (!_vdev) {
        _seat = Clutter.get_default_backend().get_default_seat();
        _vdev = _seat.create_virtual_device(Clutter.InputDeviceType.KEYBOARD_DEVICE);
    }
    const t = global.get_current_time();
    _vdev.notify_keyval(t, Clutter.KEY_Control_L, Clutter.KeyState.PRESSED);
    if (shift)
        _vdev.notify_keyval(t, Clutter.KEY_Shift_L, Clutter.KeyState.PRESSED);
    _vdev.notify_keyval(t, Clutter.KEY_v, Clutter.KeyState.PRESSED);
    _vdev.notify_keyval(t, Clutter.KEY_v, Clutter.KeyState.RELEASED);
    if (shift)
        _vdev.notify_keyval(t, Clutter.KEY_Shift_L, Clutter.KeyState.RELEASED);
    _vdev.notify_keyval(t, Clutter.KEY_Control_L, Clutter.KeyState.RELEASED);
}

export function disposePaste() {
    _vdev = null;
    _seat = null;
}
