"""Linux worker ownership, using isolated subreapers rather than the test runner."""
from pathlib import Path
import errno
import json
import os
import signal
import subprocess
import sys
from types import SimpleNamespace

import pytest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "python"))
from wls import process_ownership, workers

HARNESS = ROOT / "tests/support/worker_ownership_harness.py"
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


@pytest.mark.skipif(sys.platform != "linux", reason="Linux ownership contract")
@pytest.mark.parametrize("case", CASES)
def test_actual_worker_lifetime_and_cleanup(case):
    # The harness fails closed when the Linux kernel lacks pidfd support. Its
    # independent case process is the sole subreaper and owns fixture cleanup.
    completed = subprocess.run(
        [sys.executable, str(HARNESS), "--repo", str(ROOT), "--cases", case],
        cwd=ROOT,
        capture_output=True,
        text=True,
        timeout=40,
        check=False,
    )
    assert completed.stdout.strip(), completed.stderr
    report = json.loads(completed.stdout)
    assert report["schema"] == "wls.worker-ownership-regression.v1"
    assert len(report["cases"]) == 1
    result = report["cases"][0]
    assert result["case"] == case
    assert completed.returncode == 0, (report, completed.stderr)
    assert report["status"] == result["status"] == "pass", report
    assert result["leafWasRunningBeforeAction"] is True
    assert result["expectedTerminalOutcomeMatches"] is True
    assert result["leafStillAlive"] is False
    assert result["instrumentStillAlive"] is False
    assert result["cleanup"]["leftoverFixtureProcesses"] == []
    assert result["leafSharesInstrumentGroup"] is (
        case in {"group-normal", "group-failure"}
    )
    if case == "supervisor-exception":
        assert result["supervisorStillAliveForExceptionCheck"] is True
    if case in {"group-normal", "group-failure"}:
        receipt = result["supervisorResponse"]["receipt"]
        assert receipt["exitCode"] == (0 if case == "group-normal" else 7)
        if case == "group-normal":
            assert receipt["output"]["fixtureInstrumentExited"] is True
            assert receipt["output"]["leafPid"] == result["readyIdentities"]["leaf"]["pid"]


def fake_prctl(monkeypatch, *, return_code=0):
    calls = []

    class Prctl:
        def __call__(self, *arguments):
            calls.append(("prctl", arguments))
            return return_code

    prctl = Prctl()

    def load(name, **options):
        calls.append(("load", name, options))
        return SimpleNamespace(prctl=prctl)

    monkeypatch.setattr(process_ownership.sys, "platform", "linux")
    monkeypatch.setattr(process_ownership.ctypes, "CDLL", load)
    return calls, prctl


def test_parent_guard_preloads_libc_and_checks_parent_after_install(monkeypatch):
    calls, prctl = fake_prctl(monkeypatch)

    def parent():
        calls.append(("parent",))
        return 123

    monkeypatch.setattr(process_ownership.os, "getppid", parent)
    install = process_ownership.parent_death_guard(123)
    assert calls == [("load", None, {"use_errno": True})]
    assert prctl.restype is process_ownership.ctypes.c_int
    assert prctl.argtypes == [
        process_ownership.ctypes.c_int,
        *([process_ownership.ctypes.c_ulong] * 4),
    ]
    install()
    assert calls == [
        ("load", None, {"use_errno": True}),
        ("prctl", (1, signal.SIGKILL, 0, 0, 0)),
        ("parent",),
    ]


def test_parent_guard_fails_closed_on_prctl_error(monkeypatch):
    calls, _ = fake_prctl(monkeypatch, return_code=-1)
    monkeypatch.setattr(process_ownership.ctypes, "get_errno", lambda: errno.EPERM)

    def unexpected_parent():
        raise AssertionError("parent lookup must not conceal failed installation")

    monkeypatch.setattr(process_ownership.os, "getppid", unexpected_parent)
    install = process_ownership.parent_death_guard(123)
    with pytest.raises(OSError, match="worker-parent-guard-failed") as caught:
        install()
    assert caught.value.errno == errno.EPERM
    assert calls[-1] == ("prctl", (1, signal.SIGKILL, 0, 0, 0))


def test_parent_guard_refuses_parent_change_after_fork(monkeypatch):
    calls, _ = fake_prctl(monkeypatch)
    monkeypatch.setattr(process_ownership.os, "getppid", lambda: 456)
    install = process_ownership.parent_death_guard(123)
    with pytest.raises(RuntimeError, match="worker-parent-changed"):
        install()
    assert calls[-1] == ("prctl", (1, signal.SIGKILL, 0, 0, 0))


@pytest.mark.skipif(sys.platform != "linux", reason="Linux ownership contract")
@pytest.mark.parametrize("failure", ["installation-failure", "parent-changed"])
def test_worker_guard_refusal_prevents_workload_execution(monkeypatch, tmp_path, failure):
    workload_marker = tmp_path / "workload-executed"
    prepared_for = []

    def refusing_guard(expected_parent):
        prepared_for.append(expected_parent)
        if failure == "parent-changed":
            # The real Linux guard installs in the forked child, then rejects
            # its actual parent. The pytest process never installs that guard.
            return process_ownership.parent_death_guard(expected_parent + 1)

        def refuse():
            raise OSError(errno.EPERM, "fixture-parent-guard-failed")

        return refuse

    monkeypatch.setattr(workers, "parent_death_guard", refusing_guard)
    worker = workers.Worker(
        (
            sys.executable,
            "-c",
            "from pathlib import Path; import sys; "
            "Path(sys.argv[1]).write_text('executed'); print('{}')",
            str(workload_marker),
        ),
        "fixture:must-not-execute",
    )
    host = workers.WorkerHost({"fixture.refused-owner.v1": worker})
    with pytest.raises(subprocess.SubprocessError, match="preexec_fn"):
        host.execute("fixture.refused-owner.v1", {})
    assert prepared_for == [os.getpid()]
    assert not workload_marker.exists()


@pytest.mark.parametrize("parent", [None, True, False, 0, -1, 1.5, "123"])
def test_parent_guard_refuses_invalid_parent_before_loading_libc(monkeypatch, parent):
    calls, _ = fake_prctl(monkeypatch)
    with pytest.raises(ValueError, match="worker-parent-identity-required"):
        process_ownership.parent_death_guard(parent)
    assert calls == []


def test_parent_guard_refuses_unsupported_platform(monkeypatch):
    calls, _ = fake_prctl(monkeypatch)
    monkeypatch.setattr(process_ownership.sys, "platform", "darwin")
    with pytest.raises(RuntimeError, match="worker-parent-guard-linux-required"):
        process_ownership.parent_death_guard(123)
    assert calls == []


@pytest.mark.parametrize("missing", ["library", "prctl"])
def test_parent_guard_refuses_unavailable_linux_binding(monkeypatch, missing):
    monkeypatch.setattr(process_ownership.sys, "platform", "linux")

    def unavailable(*_arguments, **_options):
        if missing == "library":
            raise OSError(errno.ENOENT, "fixture libc unavailable")
        return SimpleNamespace()

    monkeypatch.setattr(process_ownership.ctypes, "CDLL", unavailable)
    with pytest.raises(RuntimeError, match="worker-parent-guard-unavailable"):
        process_ownership.parent_death_guard(123)


@pytest.mark.parametrize(
    "arguments",
    [
        [],
        ["--owner-pid"],
        ["--owner", "123"],
        ["--owner-pid", "123", "extra"],
        ["--owner-pid", ""],
        ["--owner-pid", "0"],
        ["--owner-pid", "0123"],
        ["--owner-pid", "-123"],
        ["--owner-pid", "+123"],
        ["--owner-pid", " 123"],
        ["--owner-pid", "123 "],
        ["--owner-pid", "1.5"],
        ["--owner-pid", "1\n"],
        ["--owner-pid", "１２３"],
        ["--owner-pid", "١٢٣"],
        ["--owner-pid", "12345678901"],
        ["--owner-pid", 123],
        ["--owner-pid", None],
    ],
)
def test_pipeline_owner_cli_rejects_malformed_arguments_before_binding(
    monkeypatch, arguments
):
    def unexpected_guard(_parent):
        raise AssertionError("malformed owner arguments reached the guard")

    monkeypatch.setattr(process_ownership, "parent_death_guard", unexpected_guard)
    with pytest.raises(ValueError, match="pipeline-owner-argument-required"):
        process_ownership.bind_pipeline_owner(arguments)


def test_pipeline_owner_cli_binds_exact_trusted_parent(monkeypatch):
    calls = []

    def guard(parent):
        calls.append(("prepare", parent))
        return lambda: calls.append(("install", parent))

    monkeypatch.setattr(process_ownership, "parent_death_guard", guard)
    process_ownership.bind_pipeline_owner(["--owner-pid", str(os.getpid())])
    assert calls == [("prepare", os.getpid()), ("install", os.getpid())]
