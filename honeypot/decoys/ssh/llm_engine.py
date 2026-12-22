import asyncio
import logging
import os
import time
from typing import Optional, Tuple
if __package__:
    from .config import HoneypotConfig
else:
    from config import HoneypotConfig

logger = logging.getLogger("ssh-honeypot.llm")


class HuggingFaceLLMEngine:
    """
    Singleton local Hugging Face Transformers inference engine.
    Loads the configured model and pinned revision once and reuses it across
    all SSH sessions.
    """

    def __init__(self, config: HoneypotConfig) -> None:
        self.config = config
        self._tokenizer = None
        self._model = None
        self._device = "cpu"
        self._load_error: Optional[str] = None
        self._loaded = False

    @property
    def is_ready(self) -> bool:
        return self._loaded and self._model is not None and self._tokenizer is not None

    @property
    def load_error(self) -> Optional[str]:
        return self._load_error

    def load_once(self) -> bool:
        if self._loaded:
            return self.is_ready

        self._loaded = True
        try:
            import torch
            from transformers import AutoModelForCausalLM, AutoTokenizer

            self._device = "cuda" if torch.cuda.is_available() else "cpu"
            dtype = torch.float16 if self._device == "cuda" else torch.float32

            logger.info(
                "Loading Hugging Face model=%s revision=%s device=%s local_only=%s",
                self.config.llm_model_id,
                self.config.llm_model_revision,
                self._device,
                self.config.llm_local_files_only,
            )
            started = time.perf_counter()

            self._tokenizer = AutoTokenizer.from_pretrained(
                self.config.llm_model_id,
                revision=self.config.llm_model_revision,
                local_files_only=self.config.llm_local_files_only,
            )
            self._model = AutoModelForCausalLM.from_pretrained(
                self.config.llm_model_id,
                revision=self.config.llm_model_revision,
                local_files_only=self.config.llm_local_files_only,
                low_cpu_mem_usage=True,
                torch_dtype=dtype,
            )
            if self._device == "cuda":
                self._model = self._model.to("cuda")
            self._model.eval()

            elapsed = round(time.perf_counter() - started, 2)
            logger.info("Hugging Face model loaded in %.2fs", elapsed)
            return True
        except Exception as exc:
            self._load_error = f"{type(exc).__name__}: {exc}"
            self._model = None
            self._tokenizer = None
            logger.error("Failed to load Hugging Face model: %s", self._load_error)
            return False

    def _generate_sync(
        self,
        command: str,
        username: str,
        cwd: str,
        cwd_listing: str,
    ) -> str:
        import torch

        system_prompt = (
            "You are a Linux Ubuntu 22.04 SSH terminal on host srv-prod-01. "
            "Output ONLY the exact raw terminal stdout/stderr for the user's command. "
            "Do not include markdown, code fences, explanations, or prompts.\n"
            f"Current user: {username}\n"
            f"Current directory: {cwd}\n"
            f"Directory contents:\n{cwd_listing.strip() or '(empty)'}"
        )

        messages = [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": command},
        ]

        if hasattr(self._tokenizer, "apply_chat_template"):
            prompt_text = self._tokenizer.apply_chat_template(
                messages, tokenize=False, add_generation_prompt=True
            )
        else:
            prompt_text = f"{system_prompt}\n$ {command}\n"

        inputs = self._tokenizer(prompt_text, return_tensors="pt")
        if self._device == "cuda":
            inputs = {k: v.to("cuda") for k, v in inputs.items()}

        do_sample = self.config.llm_temperature > 0.0
        with torch.no_grad():
            output_ids = self._model.generate(
                **inputs,
                max_new_tokens=self.config.llm_max_new_tokens,
                max_time=self.config.llm_timeout_seconds,
                do_sample=do_sample,
                temperature=self.config.llm_temperature if do_sample else None,
                pad_token_id=self._tokenizer.eos_token_id,
            )

        prompt_len = inputs["input_ids"].shape[1]
        generated_tokens = output_ids[0][prompt_len:]
        text = self._tokenizer.decode(generated_tokens, skip_special_tokens=True)
        return text.lstrip("\r\n")

    async def generate(
        self,
        command: str,
        username: str,
        cwd: str,
        cwd_listing: str,
    ) -> Tuple[Optional[str], float, Optional[str]]:
        """
        Run bounded async inference.
        Returns (generated_text, latency_ms, error_reason).
        """
        if not self.is_ready:
            return None, 0.0, self._load_error or "Model not loaded"

        started = time.perf_counter()
        try:
            text = await asyncio.wait_for(
                asyncio.to_thread(
                    self._generate_sync,
                    command,
                    username,
                    cwd,
                    cwd_listing,
                ),
                timeout=self.config.llm_timeout_seconds + 0.5,
            )
            latency_ms = round((time.perf_counter() - started) * 1000.0, 2)
            return text, latency_ms, None
        except asyncio.TimeoutError:
            latency_ms = round((time.perf_counter() - started) * 1000.0, 2)
            return None, latency_ms, "timeout"
        except Exception as exc:
            latency_ms = round((time.perf_counter() - started) * 1000.0, 2)
            return None, latency_ms, f"{type(exc).__name__}: {exc}"
