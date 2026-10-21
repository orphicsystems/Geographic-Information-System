"""Lifetime binding for fixed, trusted worker subprocesses.

Linux uses PR_SET_PDEATHSIG. Windows waits on the parent process handle and
exits when that process ends. This is process ownership, not a sandbox and not
a release qualification. No request selects the parent PID or termination signal.
"""
import ctypes
import os
import signal
import sys


def parent_death_guard(expected_parent):
    if type(expected_parent) is not int or expected_parent <= 0:
        raise ValueError('worker-parent-identity-required')
    if sys.platform == 'linux':
        return _linux_parent_death_guard(expected_parent)
    if sys.platform == 'win32':
        return _windows_parent_death_guard(expected_parent)
    raise RuntimeError('worker-parent-guard-linux-required')


def _linux_parent_death_guard(expected_parent):
    try:
        libc = ctypes.CDLL(None, use_errno=True)
        prctl = libc.prctl
        prctl.argtypes = [ctypes.c_int, ctypes.c_ulong, ctypes.c_ulong,
                         ctypes.c_ulong, ctypes.c_ulong]
        prctl.restype = ctypes.c_int
    except (OSError, AttributeError) as error:
        raise RuntimeError('worker-parent-guard-unavailable') from error

    def install():
        # PR_SET_PDEATHSIG. SIGKILL cannot be ignored by the trusted child.
        if prctl(1, signal.SIGKILL, 0, 0, 0) != 0:
            raise OSError(ctypes.get_errno(), 'worker-parent-guard-failed')
        # A parent can die between fork and installation. It must not leave a
        # newly orphaned worker running just because no signal was installed yet.
        if os.getppid() != expected_parent:
            raise RuntimeError('worker-parent-changed')

    return install


def _windows_parent_death_guard(expected_parent):
    import threading
    kernel = ctypes.WinDLL('kernel32', use_last_error=True)
    kernel.OpenProcess.argtypes = [ctypes.c_uint32, ctypes.c_int, ctypes.c_uint32]
    kernel.OpenProcess.restype = ctypes.c_void_p
    kernel.WaitForSingleObject.argtypes = [ctypes.c_void_p, ctypes.c_uint32]
    kernel.WaitForSingleObject.restype = ctypes.c_uint32
    kernel.CloseHandle.argtypes = [ctypes.c_void_p]
    if os.getppid() != expected_parent:
        raise RuntimeError('worker-parent-changed')
    handle = kernel.OpenProcess(0x00100000, 0, expected_parent)
    if not handle:
        raise OSError(ctypes.get_last_error(), 'worker-parent-guard-failed')
    if os.getppid() != expected_parent:
        kernel.CloseHandle(handle)
        raise RuntimeError('worker-parent-changed')

    def watch():
        kernel.WaitForSingleObject(handle, 0xFFFFFFFF)
        os._exit(1)

    threading.Thread(target=watch, name='wls-parent-death', daemon=True).start()

    def install():
        if os.getppid() != expected_parent:
            raise RuntimeError('worker-parent-changed')

    return install


def bind_pipeline_owner(arguments):
    if (len(arguments) != 2 or arguments[0] != '--owner-pid'
        or not isinstance(arguments[1], str) or not arguments[1].isascii()
        or not arguments[1].isdecimal() or arguments[1].startswith('0')
        or len(arguments[1]) > 10):
        raise ValueError('pipeline-owner-argument-required')
    parent_death_guard(int(arguments[1]))()
