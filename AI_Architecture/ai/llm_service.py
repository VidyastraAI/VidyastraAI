import json
import logging
import os
import threading
import time
from pathlib import Path

from dotenv import load_dotenv
from google import genai
from google.genai import types
from httpx import TimeoutException, TransportError
from ai.runtime_controls import runtime

load_dotenv(Path(__file__).resolve().parents[1] / ".env")
logger = logging.getLogger(__name__)
CLOUD_ATTEMPT_SECONDS = 45
CLOUD_BUDGET_SECONDS = 75


class GenerationUnavailable(RuntimeError):
    pass


class LLMService:
    _instance = None
    _instance_lock = threading.Lock()

    def __new__(cls):
        with cls._instance_lock:
            if cls._instance is None:
                instance = super().__new__(cls)
                instance.provider = os.getenv("AI_TEXT_PROVIDER", "auto").lower()
                configured_model = os.getenv("GEMINI_MODEL", "gemini-flash-lite-latest")
                instance.model_name = configured_model
                instance.fallback_models = list(dict.fromkeys([
                    configured_model,
                    "gemini-flash-lite-latest",
                    "gemini-3.1-flash-lite",
                    "gemini-2.5-flash",
                    "gemma-4-26b-a4b-it",
                ]))
                # Keep previously saved faculty selections usable without trying this alias automatically.
                instance.selectable_cloud_models = list(dict.fromkeys([*instance.fallback_models, "gemini-flash-latest"]))
                instance.local_name = os.getenv("LOCAL_TEXT_MODEL", "Qwen/Qwen2.5-3B-Instruct")
                api_key = os.getenv("GEMINI_API_KEY")
                instance.client = (
                    genai.Client(api_key=api_key, http_options=types.HttpOptions(
                        timeout=CLOUD_ATTEMPT_SECONDS * 1000, retry_options=types.HttpRetryOptions(attempts=1)
                    ))
                    if api_key else None
                )
                instance._local = None
                instance._local_lock = threading.Lock()
                instance._cooldown_lock = threading.Lock()
                instance._model_cooldowns = {}
                cls._instance = instance
            return cls._instance

    @property
    def gemini_disabled_reason(self):
        if self.provider == "local":
            return "Cloud generation is off in local mode."
        if self.client is None:
            return "Set GEMINI_API_KEY on the worker and restart it to enable Gemini."
        return None

    def probe_gemini(self):
        if self.gemini_disabled_reason:
            raise GenerationUnavailable(self.gemini_disabled_reason)
        if not self._active_cloud_models():
            raise GenerationUnavailable("Gemini models are temporarily on cooldown. Retry after the cooldown or select another model.")
        try:
            self._generate_cloud("Reply with OK.", 16, 0)
        except Exception as error:
            code = getattr(error, "code", None)
            if code in (401, 403) or (code == 400 and "api key" in str(error).lower()):
                message = "Gemini rejected the worker credentials. Check the API key and its model permissions."
            elif code == 429:
                message = "Gemini reached a rate or quota limit. Check the project quota before retrying."
            elif code == 404:
                message = "The configured Gemini model is unavailable. Check GEMINI_MODEL or enable alternate models."
            elif isinstance(error, (TimeoutError, TimeoutException)) or code == 504:
                message = "Gemini timed out. Retry the check shortly."
            elif isinstance(error, (TransportError, ConnectionError)):
                message = "The worker could not reach Gemini. Check its network connection."
            elif code in (500, 502, 503):
                message = "Gemini is temporarily unavailable. Retry the check shortly."
            else:
                message = "Gemini returned no usable response. Check the configured model and retry."
            raise GenerationUnavailable(message) from error

    @property
    def cloud_available(self):
        return self.gemini_disabled_reason is None and bool(self._active_cloud_models())

    def _active_cloud_models(self, model=None):
        if model:
            candidates = [model]
        elif runtime.snapshot()["fallbackToPro"]:
            candidates = self.fallback_models
        else:
            candidates = [self.model_name]
        now = time.monotonic()
        with self._cooldown_lock:
            return [m for m in candidates if now >= self._model_cooldowns.get(m, 0)]

    def defer_model(self, model_name, error):
        err_str = str(error)
        if "404" in err_str or "NOT_FOUND" in err_str:
            cooldown = 3600
        elif "429" in err_str or "503" in err_str or "UNAVAILABLE" in err_str:
            cooldown = 15
        else:
            cooldown = 20
        with self._cooldown_lock:
            self._model_cooldowns[model_name] = time.monotonic() + cooldown
        logger.warning("Gemini model %s deferred for %ss (%s).", model_name, cooldown, type(error).__name__)

    def defer_cloud(self, error):
        for model_name in self.selectable_cloud_models:
            self.defer_model(model_name, error)

    def _generate_local(self, prompt, max_tokens, temperature):
        # Queue concurrent local requests instead of rejecting after 2s
        if not self._local_lock.acquire(timeout=75):
            raise GenerationUnavailable("The local model queue timed out. Try again shortly.")
        try:
            if self._local is None:
                import torch
                from transformers import AutoModelForCausalLM, AutoTokenizer

                torch.set_num_threads(min(8, os.cpu_count() or 1))
                tokenizer = AutoTokenizer.from_pretrained(self.local_name, local_files_only=True)
                model = AutoModelForCausalLM.from_pretrained(
                    self.local_name, local_files_only=True, dtype=torch.bfloat16
                ).eval()
                self._local = (torch, tokenizer, model)

            torch, tokenizer, model = self._local
            inputs = tokenizer.apply_chat_template(
                [{"role": "user", "content": prompt}],
                add_generation_prompt=True,
                tokenize=True,
                return_dict=True,
                return_tensors="pt",
            )
            sampling = (
                {"do_sample": True, "temperature": temperature, "top_p": 0.9}
                if temperature > 0 else
                {"do_sample": False, "temperature": None, "top_p": None, "top_k": None}
            )
            capped_tokens = min(max_tokens, 512)
            with torch.inference_mode():
                output = model.generate(**inputs, max_new_tokens=capped_tokens, max_time=90, **sampling)
            runtime.record_call("local", output.shape[-1] - inputs["input_ids"].shape[-1])
            answer = tokenizer.decode(
                output[0, inputs["input_ids"].shape[-1]:], skip_special_tokens=True
            ).strip()
            if not answer:
                raise ValueError("Empty model response")
            return answer
        except Exception as error:
            logger.warning("Local text generation failed (%s).", type(error).__name__)
            raise GenerationUnavailable(
                "Text generation is unavailable. Check that Gemini or the local Qwen model is configured."
            ) from error
        finally:
            self._local_lock.release()

    def _generate_cloud(self, contents, max_tokens, temperature, *, json_output=False, schema=None, model=None):
        last_error = None
        deadline = time.monotonic() + CLOUD_BUDGET_SECONDS
        for model_name in self._active_cloud_models(model):
            remaining_ms = int((deadline - time.monotonic()) * 1000)
            if remaining_ms <= 0:
                break
            # Gemma models do not support response_mime_type='application/json'
            use_json_mime = json_output and not model_name.startswith("gemma")
            config = types.GenerateContentConfig(
                http_options=types.HttpOptions(timeout=min(remaining_ms, CLOUD_ATTEMPT_SECONDS * 1000)),
                max_output_tokens=max(512, max_tokens),
                temperature=temperature,
                response_mime_type="application/json" if use_json_mime else None,
                response_schema=schema if use_json_mime else None,
            )
            try:
                response = self.client.models.generate_content(
                    model=model_name, contents=contents, config=config
                )
                usage = getattr(response, "usage_metadata", None)
                runtime.record_call("gemini", getattr(usage, "candidates_token_count", 0))
                text = (response.text or "").strip()
                if not text:
                    raise ValueError("Empty Gemini response")
                if json_output:
                    if text.startswith("```"):
                        text = text.strip("`").removeprefix("json").strip()
                    json.loads(text)
                return text
            except Exception as error:
                last_error = error
                if isinstance(error, (TimeoutError, TimeoutException)):
                    self.defer_model(model_name, error)
                    continue
                if isinstance(error, (TransportError, ConnectionError)) or getattr(error, "code", None) in (401, 403):
                    self.defer_cloud(error)
                    break
                self.defer_model(model_name, error)
        if last_error:
            raise last_error
        raise GenerationUnavailable("No cloud models available.")

    def generate_vision_json(self, image, prompt, max_tokens=1200):
        if self.provider == "local" or self.client is None:
            raise GenerationUnavailable("Gemini vision is unavailable.")
        return self._generate_cloud(
            [image, prompt], max_tokens, 0.2, json_output=True
        )

    def _generate(self, prompt, max_tokens, temperature, *, json_output=False, schema=None, local_tokens=None):
        if self.provider != "local" and self.client is not None:
            try:
                return self._generate_cloud(
                    prompt, max_tokens, temperature, json_output=json_output, schema=schema
                )
            except Exception:
                pass
        if self.provider == "gemini":
            raise GenerationUnavailable("Gemini is unavailable. Check its API access or enable local text generation.")
        return self._generate_local(prompt, min(max_tokens, local_tokens or 512), temperature)

    def generate(self, prompt, max_tokens=1500, temperature=0.4, local_tokens=None):
        return runtime.generate(
            ("text", self.provider, self.model_name, prompt, max_tokens, temperature, local_tokens),
            lambda: self._generate(prompt, max_tokens, temperature, local_tokens=local_tokens),
        )

    def faculty_answer(self, prompt, max_tokens, temperature, provider, model):
        if provider == "auto" and model == "auto":
            return self.generate(prompt, max_tokens, temperature, local_tokens=175)
        local = provider == "local" or model == self.local_name
        if local:
            if self.provider == "gemini" or model not in ("auto", self.local_name) or provider == "gemini":
                raise GenerationUnavailable("The selected provider and model are incompatible with the worker configuration.")
            operation = lambda: self._generate_local(prompt, min(175, max_tokens), temperature)
        else:
            if self.provider == "local" or self.client is None or model not in ["auto", *self.selectable_cloud_models]:
                raise GenerationUnavailable("The selected cloud model is unavailable on this worker.")
            def operation():
                try:
                    return self._generate_cloud(prompt, max_tokens, temperature, model=None if model == "auto" else model)
                except Exception as error:
                    raise GenerationUnavailable("The selected cloud model could not respond.") from error
        return runtime.generate(("faculty", provider, model, prompt, max_tokens, temperature), operation)

    def generate_json(self, prompt, schema_class=None, local_tokens=None):
        # Practice quizzes should vary on each generation.
        return self._generate(
            prompt, 2048, 0.2, json_output=True, schema=schema_class, local_tokens=local_tokens
        )
