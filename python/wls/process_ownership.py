"""Linux lifetime binding for fixed, trusted worker subprocesses.

This is process ownership, not a sandbox for untrusted code. No request selects
the parent PID or termination signal. Load libc in the supervisor before fork.
"""
import ctypes
import os
import signal
import sys


def parent_death_guard(expected_parent):
    if sys.platform != 'linux':
        raise RuntimeError('worker-parent-guard-linux-required')
    if type(expected_parent) is not int or expected_parent <= 0:
        raise ValueError('worker-parent-identity-required')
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


def bind_pipeline_owner(arguments):
    if (len(arguments) != 2 or arguments[0] != '--owner-pid'
        or not isinstance(arguments[1], str) or not arguments[1].isascii()
        or not arguments[1].isdecimal() or arguments[1].startswith('0')
        or len(arguments[1]) > 10):
        raise ValueError('pipeline-owner-argument-required')
    parent_death_guard(int(arguments[1]))()
