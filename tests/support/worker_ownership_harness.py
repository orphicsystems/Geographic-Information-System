#!/usr/bin/env python3
"""Actual WorkerHost process ownership regression fixtures, Linux only.

Run from the repository, for example:
  python tests/support/worker_ownership_harness.py --cases cancel,normal

The driver starts a separate subreaper process per case. The subreaper, not
WorkerHost or the test runner, adopts and waits for the fixture's orphaned
children. It never calls waitpid(-1). No parent-death guard is installed on the
workers by this harness: the implementation under review must supply that.

Nested hosts must terminate their leaves on cancellation, timeout, instrument
crash, supervisor death and supervisor exceptions. The exception case keeps
the supervisor alive after the exception to distinguish finally cleanup from
parent-death cleanup. The group cases directly spawn a same-group leaf without
a WorkerHost or death guard, then exit the instrument normally or abnormally.
They test unconditional group cleanup before the host reaps its owned leader.

Do not use Popen.poll/send_signal/terminate/kill inside an implementation that
relies on keeping its owned leader unreaped until killpg: those helpers may reap.
The harness may poll its *supervisor*, which is not such an ownership leader.
"""
from __future__ import annotations

import argparse
import ctypes
import hashlib
import json
import os
from pathlib import Path
import signal
import subprocess
import sys
import tempfile
import time

SCRIPT = Path(__file__).resolve()
CASES = (
    "cancel",
    "timeout",
    "instrument-crash",
    "supervisor-kill",
    "normal",
    "supervisor-exception",
    "group-normal",
    "group-failure",
)
GROUP_CASES = {"group-normal", "group-failure"}
ROLES = {"supervisor", "instrument", "leaf"}


def identity(pid: int):
    """Use Linux process start ticks to avoid treating PID reuse as ownership."""
    try:
        raw = Path(f"/proc/{pid}/stat").read_text()
        fields = raw[raw.rfind(")") + 2 :].split()
        return {
            "pid": pid,
            "state": fields[0],
            "ppid": int(fields[1]),
            "pgrp": int(fields[2]),
            "session": int(fields[3]),
            "startTicks": int(fields[19]),
        }
    except (FileNotFoundError, ProcessLookupError):
        return None


def current(original):
    if not original:
        return None
    found = identity(original["pid"])
    return found if found and found["startTicks"] == original["startTicks"] else None


def alive(original):
    found = current(original)
    return bool(found and found["state"] not in {"Z", "X"})


def atomic_json(path: Path, value):
    temporary = path.with_name(path.name + f".{os.getpid()}.tmp")
    temporary.write_text(json.dumps(value))
    temporary.replace(path)


def marker(directory: Path, name: str):
    value = identity(os.getpid())
    if value is None:
        raise RuntimeError("fixture-process-identity-unavailable")
    atomic_json(directory / f"{name}.ready.json", value)
    return value


def wait_marker(directory: Path, name: str, seconds=10):
    path = directory / f"{name}.ready.json"
    end = time.monotonic() + seconds
    while time.monotonic() < end:
        if path.exists():
            return json.loads(path.read_text())
        time.sleep(0.01)
    raise RuntimeError(f"fixture-ready-timeout:{name}")


def install_test_subreaper():
    if sys.platform != "linux":
        raise RuntimeError("linux-only-test")
    libc = ctypes.CDLL(None, use_errno=True)
    prctl = libc.prctl
    prctl.argtypes = [
        ctypes.c_int,
        ctypes.c_ulong,
        ctypes.c_ulong,
        ctypes.c_ulong,
        ctypes.c_ulong,
    ]
    prctl.restype = ctypes.c_int
    if prctl(36, 1, 0, 0, 0) != 0:  # PR_SET_CHILD_SUBREAPER, test process only
        raise OSError(ctypes.get_errno(), "test-subreaper-unavailable")


def command(args, role):
    return [
        sys.executable,
        str(SCRIPT),
        "--role",
        role,
        "--repo",
        str(args.repo),
        "--fixture-dir",
        str(args.fixture_dir),
        "--case",
        args.case,
    ]


def fixture_processes(directory: Path):
    """Discover only this script's exact fixture directory and worker roles."""
    result = {}
    for item in Path("/proc").iterdir():
        if not item.name.isdigit():
            continue
        try:
            argv = (item / "cmdline").read_bytes().split(b"\0")
            if os.fsencode(SCRIPT) not in argv or os.fsencode(directory) not in argv:
                continue
            index = argv.index(b"--role")
            role = argv[index + 1].decode()
            if role not in ROLES:
                continue
            found = identity(int(item.name))
            if found:
                result[found["pid"]] = found
        except (FileNotFoundError, ProcessLookupError, PermissionError, ValueError, IndexError):
            continue
    # Zombies have no cmdline. Their original readiness identities remain usable.
    for role in ROLES:
        path = directory / f"{role}.ready.json"
        if path.exists():
            found = current(json.loads(path.read_text()))
            if found:
                result[found["pid"]] = found
    return result


def kill_identity(original):
    # pidfd fixes identity across the check/signal interval. No numeric PGID kill.
    if not alive(original):
        return
    descriptor = None
    try:
        descriptor = os.pidfd_open(original["pid"])
        if current(original):
            signal.pidfd_send_signal(descriptor, signal.SIGKILL)
    except ProcessLookupError:
        pass
    finally:
        if descriptor is not None:
            os.close(descriptor)


def cleanup(directory: Path, supervisor=None):
    """Kill only exact fixture identities; reap only named adopted children."""
    known = {}
    reaped = []
    deadline = time.monotonic() + 3
    while time.monotonic() < deadline:
        known.update(fixture_processes(directory))
        for found in known.values():
            kill_identity(found)
        if supervisor is not None:
            try:
                supervisor.wait(timeout=0.05)
            except subprocess.TimeoutExpired:
                pass
        for pid, found in known.items():
            if supervisor is not None and pid == supervisor.pid:
                continue
            # No waitpid(-1): another host's direct child is never consumed.
            if current(found) is None:
                continue
            try:
                waited, status = os.waitpid(pid, os.WNOHANG)
                if waited:
                    reaped.append({"pid": waited, "waitStatus": status})
            except ChildProcessError:
                pass  # Still owned by a living fixture parent, or already reaped.
        if not any(current(found) for found in known.values()):
            break
        time.sleep(0.01)
    leftovers = [value for found in known.values() if (value := current(found))]
    return {"reapedFixtureChildren": reaped, "leftoverFixtureProcesses": leftovers}


def workers(args):
    sys.path.insert(0, str(args.repo / "python"))
    from wls.workers import Worker, WorkerHost, Limits

    return Worker, WorkerHost, Limits


def fixture_worker(args, role, label):
    Worker, _, _ = workers(args)
    script_digest = "sha256:" + hashlib.sha256(SCRIPT.read_bytes()).hexdigest()
    return Worker(
        tuple(command(args, role)),
        label,
        (str(args.repo / "python"),),
        ((str(SCRIPT), script_digest),),
    )


def leaf(args):
    marker(args.fixture_dir, "leaf")
    end = time.monotonic() + 45
    while not (args.fixture_dir / "release-leaf").exists():
        if time.monotonic() >= end:
            raise RuntimeError("fixture-leaf-emergency-deadline")
        time.sleep(0.01)
    print(json.dumps({"fixtureLeafCompleted": True, "pid": os.getpid()}), flush=True)


def instrument(args):
    marker(args.fixture_dir, "instrument")
    if args.case in GROUP_CASES:
        # This child deliberately receives no WorkerHost or parent-death guard.
        # Keeping the Popen object alive avoids an implicit destructor poll.
        helper = subprocess.Popen(command(args, "leaf"), start_new_session=False)
        deadline = time.monotonic() + 20
        while not (args.fixture_dir / "release-instrument").exists():
            if time.monotonic() >= deadline:
                raise RuntimeError("fixture-instrument-release-timeout")
            time.sleep(0.01)
        print(
            json.dumps({"fixtureInstrumentExited": True, "leafPid": helper.pid}),
            flush=True,
        )
        # Leave the helper alive. The outer host owns group cleanup on both exits.
        os._exit(0 if args.case == "group-normal" else 7)
    _, WorkerHost, Limits = workers(args)
    host = WorkerHost(
        {"fixture.inner.v1": fixture_worker(args, "leaf", "fixture:inner")},
        Limits(wall_seconds=30),
    )
    receipt = host.execute("fixture.inner.v1", {"fixture": args.case})
    print(json.dumps({"innerReceipt": receipt}), flush=True)


def supervisor(args):
    marker(args.fixture_dir, "supervisor")
    _, WorkerHost, Limits = workers(args)

    class Cancellation:
        def is_set(self):
            if (args.fixture_dir / "raise-supervisor-exception").exists():
                raise RuntimeError("fixture-supervisor-exception")
            return (args.fixture_dir / "cancel").exists()

    host = WorkerHost(
        {"fixture.outer.v1": fixture_worker(args, "instrument", "fixture:outer")},
        Limits(wall_seconds=5 if args.case == "timeout" else 15),
    )
    try:
        receipt = host.execute(
            "fixture.outer.v1", {"fixture": args.case}, cancelled=Cancellation()
        )
        print(json.dumps({"receipt": receipt}), flush=True)
    except Exception as error:
        result = {"supervisorException": type(error).__name__, "message": str(error)}
        if args.case == "supervisor-exception":
            atomic_json(args.fixture_dir / "exception.ready.json", result)
            # Keep the caller alive: parent-death alone cannot hide missing finally.
            deadline = time.monotonic() + 12
            while not (args.fixture_dir / "release-supervisor").exists():
                if time.monotonic() >= deadline:
                    break
                time.sleep(0.01)
        print(json.dumps(result), flush=True)


def run_case(args):
    install_test_subreaper()
    result = {"case": args.case, "status": "error"}
    process = None
    try:
        process = subprocess.Popen(
            command(args, "supervisor"),
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            text=True,
            start_new_session=True,
        )
        parent = wait_marker(args.fixture_dir, "supervisor")
        instrument_id = wait_marker(args.fixture_dir, "instrument")
        leaf_id = wait_marker(args.fixture_dir, "leaf")
        result["readyIdentities"] = {
            "supervisor": parent, "instrument": instrument_id, "leaf": leaf_id
        }
        result["leafWasRunningBeforeAction"] = alive(leaf_id)
        if not result["leafWasRunningBeforeAction"]:
            raise RuntimeError("leaf-ended-before-action")
        result["leafSharesInstrumentGroup"] = (
            leaf_id["pgrp"] == instrument_id["pgrp"]
        )
        if result["leafSharesInstrumentGroup"] != (args.case in GROUP_CASES):
            raise RuntimeError("fixture-process-group-layout-mismatch")
        if args.case == "cancel":
            (args.fixture_dir / "cancel").touch()
        elif args.case == "instrument-crash":
            kill_identity(instrument_id)
        elif args.case == "supervisor-kill":
            kill_identity(parent)
        elif args.case == "normal":
            (args.fixture_dir / "release-leaf").touch()
        elif args.case in GROUP_CASES:
            (args.fixture_dir / "release-instrument").touch()
        elif args.case == "supervisor-exception":
            (args.fixture_dir / "raise-supervisor-exception").touch()
            result["caughtException"] = wait_marker(args.fixture_dir, "exception", 5)
        if args.case != "supervisor-exception":
            stdout, stderr = process.communicate(timeout=9)
            result["supervisorReturnCode"] = process.returncode
            result["supervisorStderr"] = stderr[-4096:]
            if stdout.strip():
                result["supervisorResponse"] = json.loads(stdout)
        # This observation happens BEFORE cleanup, which would otherwise hide leaks.
        settle = time.monotonic() + 1
        while alive(leaf_id) and time.monotonic() < settle:
            time.sleep(0.01)
        result["leafStateBeforeCleanup"] = current(leaf_id)
        result["leafStillAlive"] = alive(leaf_id)
        result["instrumentStillAlive"] = alive(instrument_id)
        if args.case == "supervisor-exception":
            result["supervisorStillAliveForExceptionCheck"] = alive(parent)
            (args.fixture_dir / "release-supervisor").touch()
            stdout, stderr = process.communicate(timeout=3)
            result["supervisorReturnCode"] = process.returncode
            result["supervisorStderr"] = stderr[-4096:]
            result["supervisorResponse"] = json.loads(stdout)
        expected = {
            "cancel": "cancelled",
            "timeout": "time-limited",
            "instrument-crash": "failed",
            "normal": "completed",
            "group-normal": "completed",
            "group-failure": "failed",
        }.get(args.case)
        response = result.get("supervisorResponse", {})
        status_matches = (
            response.get("receipt", {}).get("status") == expected
            if expected is not None
            else process.returncode == -signal.SIGKILL
            if args.case == "supervisor-kill"
            else response.get("message") == "fixture-supervisor-exception"
            and result.get("supervisorStillAliveForExceptionCheck") is True
        )
        result["expectedTerminalOutcomeMatches"] = status_matches
        result["status"] = (
            "pass"
            if status_matches
            and not result["leafStillAlive"]
            and not result["instrumentStillAlive"]
            else "fail"
        )
    except Exception as error:
        result["error"] = f"{type(error).__name__}: {error}"
    finally:
        result["cleanup"] = cleanup(args.fixture_dir, process)
        if result["cleanup"]["leftoverFixtureProcesses"]:
            result["status"] = "error"
        if process is not None:
            for stream in (process.stdout, process.stderr):
                if stream:
                    stream.close()
    print(json.dumps(result), flush=True)
    return 0 if result["status"] == "pass" else 1


def driver(args):
    if sys.platform != "linux":
        raise RuntimeError("linux-only-test")
    if not hasattr(os, "pidfd_open") or not hasattr(signal, "pidfd_send_signal"):
        raise RuntimeError("linux-pidfd-test-support-required")
    # Refuse before spawning fixtures if the kernel cannot provide stable handles.
    descriptor = os.pidfd_open(os.getpid())
    os.close(descriptor)
    selected = args.cases.split(",") if args.cases else list(CASES)
    if not selected or any(case not in CASES for case in selected):
        raise ValueError("unknown-fixture-case")
    results = []
    for case in selected:
        with tempfile.TemporaryDirectory(prefix="wls-worker-ownership-") as directory:
            args.fixture_dir = Path(directory)
            args.case = case
            process = subprocess.Popen(
                command(args, "case"),
                stdout=subprocess.PIPE,
                stderr=subprocess.PIPE,
                text=True,
                start_new_session=True,
            )
            try:
                stdout, stderr = process.communicate(timeout=28)
                result = json.loads(stdout)
                if stderr.strip():
                    result["caseHarnessStderr"] = stderr[-4096:]
            except Exception as error:
                # Emergency fallback still targets only this fixture directory.
                fallback = cleanup(args.fixture_dir)
                if process.poll() is None:
                    process.kill()
                process.wait()
                result = {
                    "case": case, "status": "error",
                    "error": f"{type(error).__name__}: {error}",
                    "emergencyCleanup": fallback,
                }
            finally:
                for stream in (process.stdout, process.stderr):
                    if stream:
                        stream.close()
            results.append(result)
    report = {
        "schema": "wls.worker-ownership-regression.v1",
        "scope": "Linux actual WorkerHost fixtures; no NCP or production claim",
        "status": "pass" if all(r["status"] == "pass" for r in results) else "fail",
        "cases": results,
    }
    print(json.dumps(report, indent=2), flush=True)
    return 0 if report["status"] == "pass" else 1


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--repo", type=Path, default=SCRIPT.parents[2])
    parser.add_argument("--cases", help="Comma-separated cases for the outer driver")
    parser.add_argument("--role", choices=("driver", "case", *sorted(ROLES)), default="driver")
    parser.add_argument("--fixture-dir", type=Path)
    parser.add_argument("--case", choices=CASES)
    args = parser.parse_args()
    args.repo = args.repo.resolve()
    if args.role != "driver":
        if args.fixture_dir is None or args.case is None:
            parser.error("fixture roles require --fixture-dir and --case")
        args.fixture_dir = args.fixture_dir.resolve(strict=True)
    if args.role == "driver":
        return driver(args)
    if args.role == "case":
        return run_case(args)
    {"supervisor": supervisor, "instrument": instrument, "leaf": leaf}[args.role](args)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
