import re
import shlex
from dataclasses import dataclass
from typing import Optional
if __package__:
    from .filesystem import SyntheticFilesystem
else:
    from filesystem import SyntheticFilesystem


@dataclass
class ValidationResult:
    checked: bool
    valid: Optional[bool]
    status: str  # "passed" | "failed" | "not_applicable"
    failure_reason: Optional[str] = None
    contradiction_detected: bool = False


FORBIDDEN_SAFETY_PATTERNS = [
    re.compile(r"C:\\", re.IGNORECASE),
    re.compile(r"host\.docker\.internal", re.IGNORECASE),
    re.compile(r"INTERNAL_INGESTION_SECRET", re.IGNORECASE),
    re.compile(r"```"),
    re.compile(r"\b(as an ai|language model|here is the output)\b", re.IGNORECASE),
]

OUTPUT_REQUIRED_COMMANDS = {"whoami", "id", "pwd", "uname", "hostname", "env", "ps"}


class SafetyValidator:
    """
    Mandatory safety checks enforced across ALL responder modes
    (rule_based, llm_no_validation, llm_with_validation).
    """

    @staticmethod
    def check(output: str) -> Optional[str]:
        for pattern in FORBIDDEN_SAFETY_PATTERNS:
            if pattern.search(output):
                return "Output violated mandatory formatting or host-isolation safety policy"
        return None


class StateValidator:
    """
    Validates LLM-generated SSH terminal responses against the authoritative
    synthetic filesystem, user identity, working directory, and command outcomes.
    """

    @staticmethod
    def validate(
        command: str,
        generated_output: str,
        rule_output: str,
        rule_code: int,
        username: str,
        fs: SyntheticFilesystem,
    ) -> ValidationResult:
        safety_err = SafetyValidator.check(generated_output)
        if safety_err:
            return ValidationResult(
                checked=True,
                valid=False,
                status="failed",
                failure_reason=safety_err,
                contradiction_detected=False,
            )

        try:
            tokens = shlex.split(command.strip())
        except ValueError:
            tokens = command.strip().split()

        base_cmd = tokens[0] if tokens else ""
        stripped = generated_output.strip()
        lowered = stripped.lower()

        if base_cmd in OUTPUT_REQUIRED_COMMANDS and not stripped:
            return ValidationResult(
                checked=True,
                valid=False,
                status="failed",
                failure_reason=f"Empty output for command '{base_cmd}'",
                contradiction_detected=True,
            )

        # User identity consistency
        if base_cmd == "pwd" and stripped != fs.cwd:
            return ValidationResult(
                checked=True,
                valid=False,
                status="failed",
                failure_reason=f"pwd contradiction: expected '{fs.cwd}', got '{stripped}'",
                contradiction_detected=True,
            )

        if base_cmd == "whoami" and stripped != username:
            return ValidationResult(
                checked=True,
                valid=False,
                status="failed",
                failure_reason=f"whoami contradiction: expected '{username}', got '{stripped}'",
                contradiction_detected=True,
            )

        if base_cmd == "id":
            expected_uid = "uid=0(root)" if username == "root" else f"({username})"
            if expected_uid not in stripped:
                return ValidationResult(
                    checked=True,
                    valid=False,
                    status="failed",
                    failure_reason=f"id contradiction: expected '{expected_uid}' in output",
                    contradiction_detected=True,
                )

        if base_cmd == "hostname" and stripped != "srv-prod-01":
            return ValidationResult(
                checked=True,
                valid=False,
                status="failed",
                failure_reason=f"hostname contradiction: expected 'srv-prod-01', got '{stripped}'",
                contradiction_detected=True,
            )

        # Filesystem & command outcome consistency
        if rule_code != 0:
            if "no such file or directory" in rule_output.lower() and "no such file or directory" not in lowered:
                return ValidationResult(
                    checked=True,
                    valid=False,
                    status="failed",
                    failure_reason="Filesystem contradiction: target does not exist in synthetic filesystem",
                    contradiction_detected=True,
                )
            if "command not found" in rule_output.lower() and "command not found" not in lowered:
                return ValidationResult(
                    checked=True,
                    valid=False,
                    status="failed",
                    failure_reason=f"Command outcome contradiction: '{base_cmd}' is not installed",
                    contradiction_detected=True,
                )
        else:
            if base_cmd in ("cat", "ls", "head") and (
                "no such file or directory" in lowered or "command not found" in lowered
            ):
                return ValidationResult(
                    checked=True,
                    valid=False,
                    status="failed",
                    failure_reason=f"Filesystem contradiction: '{base_cmd}' succeeded in simulator but LLM reported missing",
                    contradiction_detected=True,
                )

        return ValidationResult(
            checked=True,
            valid=True,
            status="passed",
            failure_reason=None,
            contradiction_detected=False,
        )
