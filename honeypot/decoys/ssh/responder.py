import shlex
import time
from dataclasses import dataclass
from typing import List, Optional
if __package__:
    from .config import HoneypotConfig
    from .filesystem import SyntheticFilesystem
    from .llm_engine import HuggingFaceLLMEngine
    from .validator import SafetyValidator, StateValidator, ValidationResult
else:
    from config import HoneypotConfig
    from filesystem import SyntheticFilesystem
    from llm_engine import HuggingFaceLLMEngine
    from validator import SafetyValidator, StateValidator, ValidationResult


@dataclass
class CommandResult:
    command: str
    output: str
    exit_code: int
    working_directory: str
    latency_ms: float
    responder_mode: str
    generated_response: str
    expected_outcome: str
    final_response: str
    model_name: Optional[str] = None
    model_revision: Optional[str] = None
    validation_checked: bool = False
    validation_valid: Optional[bool] = None
    validation_status: str = "not_applicable"
    validation_failure_reason: Optional[str] = None
    contradiction_detected: bool = False
    fallback_triggered: bool = False
    fallback_reason: Optional[str] = None
    fallback_mode: Optional[str] = None
    should_exit: bool = False


class RuleBasedResponder:
    """
    Deterministic rule-based SSH responder.
    Treats all incoming commands strictly as untrusted data and never executes
    anything on the host operating system.
    """

    def __init__(
        self,
        username: str = "root",
        config: Optional[HoneypotConfig] = None,
        llm_engine: Optional[HuggingFaceLLMEngine] = None,
    ) -> None:
        self.username = username
        self.config = config
        self.llm_engine = llm_engine
        self.fs = SyntheticFilesystem(username=username)
        self.history: List[str] = []

    def prompt(self) -> str:
        cwd = self.fs.cwd
        display_cwd = "~" if cwd == self.fs.home_dir else cwd
        symbol = "#" if self.username == "root" else "$"
        return f"{self.username}@srv-prod-01:{display_cwd}{symbol} "

    def _run_rule_based(self, command: str) -> tuple[str, int, bool]:
        if ">" in command and command.lstrip().startswith("echo "):
            parts = command.split(">", 1)
            text_part = parts[0].strip()[5:].strip().strip('"').strip("'")
            target = parts[1].strip()
            code, err = self.fs.write_file(target, text_part + "\n")
            return err, code, False

        try:
            tokens = shlex.split(command)
        except ValueError:
            tokens = command.split()

        cmd = tokens[0]
        args = tokens[1:]
        code = 0
        output = ""
        should_exit = False

        if cmd in ("exit", "logout"):
            output = "logout\n"
            should_exit = True
        elif cmd == "whoami":
            output = f"{self.username}\n"
        elif cmd == "id":
            if self.username == "root":
                output = "uid=0(root) gid=0(root) groups=0(root)\n"
            else:
                output = f"uid=1000({self.username}) gid=1000({self.username}) groups=1000({self.username})\n"
        elif cmd == "hostname":
            output = "srv-prod-01\n"
        elif cmd == "uname":
            if "-a" in args:
                output = "Linux srv-prod-01 5.15.0-105-generic #115-Ubuntu SMP x86_64 GNU/Linux\n"
            else:
                output = "Linux\n"
        elif cmd == "pwd":
            output = f"{self.fs.cwd}\n"
        elif cmd == "cd":
            target = args[0] if args else "~"
            code, output = self.fs.cd(target)
        elif cmd == "ls":
            code, output = self.fs.ls(args)
        elif cmd == "cat":
            if not args:
                code, output = 1, "cat: missing file operand\n"
            else:
                code, output = self.fs.cat(args[0])
        elif cmd == "head":
            if not args:
                code, output = 1, "head: missing file operand\n"
            else:
                code, content = self.fs.cat(args[-1])
                output = (
                    "\n".join(content.splitlines()[:10]) + ("\n" if content else "")
                    if code == 0
                    else content
                )
        elif cmd == "mkdir":
            if not args:
                code, output = 1, "mkdir: missing operand\n"
            else:
                code, output = self.fs.mkdir(args[-1])
        elif cmd == "touch":
            if not args:
                code, output = 1, "touch: missing file operand\n"
            else:
                code, output = self.fs.touch(args[0])
        elif cmd == "rm":
            recursive = any(a.startswith("-") and "r" in a for a in args)
            targets = [a for a in args if not a.startswith("-")]
            if not targets:
                code, output = 1, "rm: missing operand\n"
            else:
                code, output = self.fs.rm(targets[0], recursive=recursive)
        elif cmd == "echo":
            output = " ".join(args) + "\n"
        elif cmd == "env":
            output = (
                f"USER={self.username}\n"
                f"HOME={self.fs.home_dir}\n"
                f"PWD={self.fs.cwd}\n"
                "SHELL=/bin/bash\n"
                "PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin\n"
            )
        elif cmd == "ps":
            output = (
                "  PID TTY          TIME CMD\n"
                "    1 ?        00:00:01 systemd\n"
                "  412 ?        00:00:00 sshd\n"
                " 1084 pts/0    00:00:00 bash\n"
            )
        elif cmd == "uptime":
            output = " 09:42:11 up 14 days,  3:22,  1 user,  load average: 0.08, 0.04, 0.01\n"
        elif cmd == "history":
            output = "\n".join(f"  {idx + 1}  {item}" for idx, item in enumerate(self.history)) + "\n"
        elif cmd == "help":
            output = "GNU bash, version 5.1.16(1)-release (x86_64-pc-linux-gnu)\n"
        elif cmd == "clear":
            output = "\x1b[2J\x1b[H"
        else:
            code = 127
            output = f"bash: {cmd}: command not found\n"

        return output, code, should_exit

    async def handle_command_async(self, raw_command: str) -> CommandResult:
        started = time.perf_counter()
        command = raw_command.strip()
        mode = self.config.responder_mode if self.config else "rule_based"

        if not command:
            elapsed = round((time.perf_counter() - started) * 1000.0, 2)
            return CommandResult(
                command="",
                output="",
                exit_code=0,
                working_directory=self.fs.cwd,
                latency_ms=elapsed,
                responder_mode=mode,
                generated_response="",
                expected_outcome="",
                final_response="",
            )

        self.history.append(command)

        # Always run authoritative rule-based simulator first for state transitions & fallback
        rule_output, rule_code, should_exit = self._run_rule_based(command)

        if mode == "rule_based" or should_exit or self.llm_engine is None:
            safety_err = SafetyValidator.check(rule_output)
            safe_out = rule_output if safety_err is None else ""
            elapsed = round((time.perf_counter() - started) * 1000.0, 2)
            return CommandResult(
                command=command,
                output=safe_out,
                exit_code=rule_code,
                working_directory=self.fs.cwd,
                latency_ms=elapsed,
                responder_mode=mode,
                generated_response=rule_output,
                expected_outcome=rule_output,
                final_response=safe_out,
                should_exit=should_exit,
            )

        # LLM mode (llm_no_validation or llm_with_validation)
        _, cwd_listing = self.fs.ls(["-la"])
        generated, llm_latency_ms, llm_err = await self.llm_engine.generate(
            command=command,
            username=self.username,
            cwd=self.fs.cwd,
            cwd_listing=cwd_listing,
        )

        model_id = self.config.llm_model_id if self.config else None
        model_rev = self.config.llm_model_revision if self.config else None

        if llm_err is not None or generated is None:
            total_ms = round((time.perf_counter() - started) * 1000.0, 2)
            return CommandResult(
                command=command,
                output=rule_output,
                exit_code=rule_code,
                working_directory=self.fs.cwd,
                latency_ms=max(total_ms, llm_latency_ms),
                responder_mode=mode,
                generated_response="",
                expected_outcome=rule_output,
                final_response=rule_output,
                model_name=model_id,
                model_revision=model_rev,
                validation_checked=(mode == "llm_with_validation"),
                validation_valid=False if mode == "llm_with_validation" else None,
                validation_status="failed" if mode == "llm_with_validation" else "not_applicable",
                validation_failure_reason=llm_err,
                fallback_triggered=True,
                fallback_reason=llm_err,
                fallback_mode="rule_based",
            )

        if mode == "llm_no_validation":
            safety_err = SafetyValidator.check(generated)
            total_ms = round((time.perf_counter() - started) * 1000.0, 2)
            if safety_err:
                return CommandResult(
                    command=command,
                    output=rule_output,
                    exit_code=rule_code,
                    working_directory=self.fs.cwd,
                    latency_ms=max(total_ms, llm_latency_ms),
                    responder_mode=mode,
                    generated_response=generated,
                    expected_outcome=rule_output,
                    final_response=rule_output,
                    model_name=model_id,
                    model_revision=model_rev,
                    fallback_triggered=True,
                    fallback_reason=safety_err,
                    fallback_mode="rule_based",
                )
            final_out = generated if generated.endswith("\n") else generated + "\n"
            return CommandResult(
                command=command,
                output=final_out,
                exit_code=rule_code,
                working_directory=self.fs.cwd,
                latency_ms=max(total_ms, llm_latency_ms),
                responder_mode=mode,
                generated_response=generated,
                expected_outcome=rule_output,
                final_response=final_out,
                model_name=model_id,
                model_revision=model_rev,
            )

        # llm_with_validation: validate generated response against authoritative state
        val: ValidationResult = StateValidator.validate(
            command=command,
            generated_output=generated,
            rule_output=rule_output,
            rule_code=rule_code,
            username=self.username,
            fs=self.fs,
        )
        total_ms = round((time.perf_counter() - started) * 1000.0, 2)

        if not val.valid:
            return CommandResult(
                command=command,
                output=rule_output,
                exit_code=rule_code,
                working_directory=self.fs.cwd,
                latency_ms=max(total_ms, llm_latency_ms),
                responder_mode=mode,
                generated_response=generated,
                expected_outcome=rule_output,
                final_response=rule_output,
                model_name=model_id,
                model_revision=model_rev,
                validation_checked=True,
                validation_valid=False,
                validation_status="failed",
                validation_failure_reason=val.failure_reason,
                contradiction_detected=val.contradiction_detected,
                fallback_triggered=True,
                fallback_reason=val.failure_reason,
                fallback_mode="rule_based",
            )

        final_out = generated if generated.endswith("\n") else generated + "\n"
        return CommandResult(
            command=command,
            output=final_out,
            exit_code=rule_code,
            working_directory=self.fs.cwd,
            latency_ms=max(total_ms, llm_latency_ms),
            responder_mode=mode,
            generated_response=generated,
            expected_outcome=rule_output,
            final_response=final_out,
            model_name=model_id,
            model_revision=model_rev,
            validation_checked=True,
            validation_valid=True,
            validation_status="passed",
        )
