import { Link } from "@tanstack/react-router";

type HttpMethod = "GET" | "POST" | "DELETE";

interface EndpointDetails {
  method: HttpMethod;
  path: string;
  summary: string;
  auth: string;
  request?: string[];
  response: string[];
  notes?: string[];
  errors?: string[];
  example?: string;
}

const generationEndpoints: EndpointDetails[] = [
  {
    method: "POST",
    path: "/generate/",
    summary: "Generate a complete response for a prompt.",
    auth: "No token required",
    request: [
      "prompt — non-empty string",
      "max_new_tokens — integer from 1 to 2048; default 100",
      "temperature — number from 0 to 2; default 0.7",
      "do_sample — boolean; default true",
      "use_kv_cache — boolean; default true",
    ],
    response: [
      "response — generated text",
      "input_tokens, output_tokens — token counts",
      "generation_time — elapsed seconds",
      "tokens_per_second — output throughput",
    ],
    errors: [
      "422 — request body failed validation",
      "503 — inference queue is full",
      "504 — request waited too long for inference",
      "500 — inference failed",
    ],
    example: `curl -X POST http://localhost:8000/generate/ \\
  -H "Content-Type: application/json" \\
  -d '{"prompt":"Explain KV caching","max_new_tokens":100}'`,
  },
  {
    method: "POST",
    path: "/generate/stream",
    summary: "Generate a response as newline-delimited JSON (NDJSON).",
    auth: "No token required",
    request: [
      "Accepts the same JSON body as POST /generate/.",
    ],
    response: [
      'Each line is a JSON event with type "token" and text.',
      'The first token event also includes ttft in seconds.',
      'The final "complete" event includes input_tokens, output_tokens, generation_time, tokens_per_second, and ttft.',
      'A "error" event may be returned for a full queue, timeout, or inference failure.',
    ],
    notes: ["Content-Type: application/x-ndjson"],
    example: `curl -N -X POST http://localhost:8000/generate/stream \\
  -H "Content-Type: application/json" \\
  -d '{"prompt":"Explain KV caching","max_new_tokens":100}'`,
  },
];

const authenticationEndpoints: EndpointDetails[] = [
  {
    method: "POST",
    path: "/auth/register",
    summary: "Create an account and return an access token.",
    auth: "No token required",
    request: [
      "email — valid email address",
      "password — 6 to 100 characters",
    ],
    response: [
      "access_token — JWT access token",
      'token_type — "bearer"',
      "user — id, email, created_at, last_login, is_active",
    ],
    errors: [
      "400 — email is already registered",
      "422 — request body failed validation",
      "500 — user could not be created",
    ],
  },
  {
    method: "POST",
    path: "/auth/login",
    summary: "Authenticate an account and return an access token.",
    auth: "No token required",
    request: ["email — valid email address", "password — account password"],
    response: [
      "access_token — JWT access token",
      'token_type — "bearer"',
      "user — id, email, created_at, last_login, is_active",
    ],
    errors: [
      "401 — incorrect email or password",
      "422 — request body failed validation",
    ],
    notes: ["Access tokens expire after 30 minutes."],
  },
  {
    method: "GET",
    path: "/auth/me",
    summary: "Return the account associated with the access token.",
    auth: "Bearer token required",
    response: [
      "id, email, created_at, last_login, is_active",
    ],
    errors: [
      "401 — missing, invalid, or expired token",
      "404 — account no longer exists",
    ],
    example: `curl http://localhost:8000/auth/me \\
  -H "Authorization: Bearer <access_token>"`,
  },
];

const benchmarkEndpoints: EndpointDetails[] = [
  {
    method: "POST",
    path: "/benchmark/",
    summary: "Run a benchmark and stream progress and summary events.",
    auth: "Bearer token required",
    request: [
      "prompt — non-empty string",
      "runs — integer from 1 to 100; default 5",
      "max_new_tokens — integer from 1 to 2048; default 256",
      "temperature — number from 0 to 2; default 0.7",
      "do_sample — boolean; default true",
      "use_kv_cache — boolean; default true",
    ],
    response: [
      'Newline-delimited JSON events: "run_complete" after each successful run, or "run_error" if a run fails.',
      'The final "benchmark_complete" event includes run totals, average token/timing metrics, peak RAM/GPU metrics, throughput_samples, use_kv_cache, and the saved result id.',
    ],
    errors: ["401 — missing, invalid, or expired token", "422 — request body failed validation"],
    notes: [
      "Content-Type: application/x-ndjson",
      "The benchmark summary is saved to the authenticated user's history.",
    ],
    example: `curl -N -X POST http://localhost:8000/benchmark/ \\
  -H "Authorization: Bearer <access_token>" \\
  -H "Content-Type: application/json" \\
  -d '{"prompt":"Summarize inference","runs":3}'`,
  },
  {
    method: "GET",
    path: "/benchmark/history",
    summary: "List benchmark results saved for the current account.",
    auth: "Bearer token required",
    response: [
      "An array of benchmark results.",
      "Each result includes id, created_at, use_kv_cache, run totals, average input/output tokens, average TTFT, generation time and throughput, peak RAM/GPU metrics, and throughput_samples.",
    ],
    errors: ["401 — missing, invalid, or expired token"],
  },
  {
    method: "DELETE",
    path: "/benchmark/history/{result_id}",
    summary: "Delete one saved benchmark result belonging to the current account.",
    auth: "Bearer token required",
    request: ["result_id — integer path parameter"],
    response: ["deleted — true", "id — deleted result id"],
    errors: [
      "401 — missing, invalid, or expired token",
      "404 — result does not exist or does not belong to the current account",
    ],
    example: `curl -X DELETE http://localhost:8000/benchmark/history/12 \\
  -H "Authorization: Bearer <access_token>"`,
  },
];

const systemEndpoints: EndpointDetails[] = [
  {
    method: "GET",
    path: "/health",
    summary: "Check that the API process is responding.",
    auth: "No token required",
    response: [
      'status — "ok"',
      'service — "tensorserve"',
      "model_name — loaded model name, or null while unavailable",
    ],
  },
  {
    method: "GET",
    path: "/model",
    summary: "Get the currently loaded model and execution device.",
    auth: "No token required",
    response: ["model_name — model name, or null", 'device — execution device, or "unknown"'],
  },
  {
    method: "GET",
    path: "/engine/info",
    summary: "Get inference engine status and model information.",
    auth: "No token required",
    response: [
      "model_name — configured model name",
      "device — execution device",
      'status — "ready", "loading", or "error"',
      'backend — "tensorserve"',
    ],
  },
  {
    method: "GET",
    path: "/engine/model",
    summary: "Alias for GET /engine/info.",
    auth: "No token required",
    response: [
      "Returns the same model_name, device, status, and backend fields as GET /engine/info.",
    ],
  },
  {
    method: "GET",
    path: "/engine/models",
    summary: "List models available for selection and report the active model status.",
    auth: "No token required",
    response: [
      "models — allowed model entries with id, label, parameter count, description, and model page URL",
      "current_model — active model identifier, or null",
      'status — "ready", "loading", or "error"',
      "progress — current loading stage, step, total steps, and status message",
    ],
  },
  {
    method: "POST",
    path: "/engine/model",
    summary: "Load an available model and make it the backend's active model.",
    auth: "Bearer token required",
    request: ["model_name — identifier from GET /engine/models"],
    response: [
      "model_name — selected model identifier",
      'status — "ready"',
      "message — load result",
    ],
    errors: [
      "401 — missing, invalid, or expired token",
      "409 — another model change is underway, or generation/benchmark work is active",
      "422 — model_name is not in the available model catalog",
      "500 — selected model could not be loaded or saved",
    ],
    notes: [
      "The selection applies to all users of this backend and is persisted across restarts.",
      "The endpoint restores the previous model if loading or saving the selection fails.",
    ],
    example: `curl -X POST http://localhost:8000/engine/model \\
  -H "Authorization: Bearer <access_token>" \\
  -H "Content-Type: application/json" \\
  -d '{"model_name":"HuggingFaceTB/SmolLM2-360M-Instruct"}'`,
  },
  {
    method: "GET",
    path: "/metrics/",
    summary: "Read inference, queue, CPU, RAM, and GPU metrics.",
    auth: "No token required",
    response: [
      "model_name, active_requests, queue_size",
      "total_requests, failed_requests",
      "last_input_tokens, last_output_tokens, last_generation_time, last_tokens_per_second, last_ttft",
      "cpu_percent, ram_percent, ram_used_mb, ram_total_mb",
      "gpu_available, gpu_name, gpu_utilization_percent",
      "gpu_memory_used_mb, gpu_memory_total_mb, gpu_temperature_c, gpu_power_usage_w",
    ],
    errors: ["422 — response validation failed"],
    notes: [
      "The current backend handler references an undefined queue status variable, so this endpoint currently returns HTTP 500 until that backend issue is fixed.",
    ],
  },
];

function Endpoint({ endpoint }: { endpoint: EndpointDetails }) {
  return (
    <article className="py-6 first:pt-0">
      <div className="flex flex-wrap items-center gap-2">
        <span className="rounded-md bg-primary/10 px-2 py-1 font-mono text-xs font-semibold text-primary">
          {endpoint.method}
        </span>
        <code className="break-all font-mono text-sm text-foreground">
          {endpoint.path}
        </code>
      </div>
      <p className="mt-3 text-sm leading-6 text-muted-foreground">
        {endpoint.summary}
      </p>
      <p className="mt-3 text-sm">
        <span className="font-medium text-foreground">Authentication: </span>
        <span className="text-muted-foreground">{endpoint.auth}</span>
      </p>

      {endpoint.request && (
        <DetailList title="Request" items={endpoint.request} />
      )}
      <DetailList title="Response" items={endpoint.response} />
      {endpoint.errors && <DetailList title="Errors" items={endpoint.errors} />}
      {endpoint.notes && <DetailList title="Notes" items={endpoint.notes} />}
      {endpoint.example && (
        <div className="mt-4">
          <h4 className="mb-2 text-sm font-medium text-foreground">Example</h4>
          <pre className="overflow-x-auto rounded-lg border border-border bg-elevated p-4 font-mono text-xs leading-6 text-secondary-foreground">
            <code>{endpoint.example}</code>
          </pre>
        </div>
      )}
    </article>
  );
}

function DetailList({ title, items }: { title: string; items: string[] }) {
  return (
    <div className="mt-4">
      <h4 className="mb-2 text-sm font-medium text-foreground">{title}</h4>
      <ul className="list-disc space-y-1 pl-5 text-sm leading-6 text-muted-foreground">
        {items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </div>
  );
}

function EndpointSection({
  id,
  title,
  description,
  endpoints,
}: {
  id: string;
  title: string;
  description: string;
  endpoints: EndpointDetails[];
}) {
  return (
    <section id={id} className="scroll-mt-8 border-t border-border py-7">
      <h2 className="text-xl font-semibold tracking-tight text-foreground">
        {title}
      </h2>
      <p className="mt-2 text-sm leading-6 text-muted-foreground">
        {description}
      </p>
      <div className="mt-5 divide-y divide-border">
        {endpoints.map((endpoint) => (
          <Endpoint key={`${endpoint.method}-${endpoint.path}`} endpoint={endpoint} />
        ))}
      </div>
    </section>
  );
}

export default function ApiDocumentation() {
  return (
    <div className="min-h-screen bg-background px-5 pb-16 pt-16 text-foreground sm:px-8 lg:px-12 lg:pt-12">
      <main className="mx-auto max-w-4xl">
        <header className="border-b border-border pb-6">
          <p className="mb-3 text-xs font-medium uppercase tracking-[0.16em] text-primary">
            TensorServe API
          </p>
          <h1 className="text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
            Getting Started
          </h1>
          <p className="mt-4 max-w-3xl text-sm leading-6 text-muted-foreground">
            Use the TensorServe HTTP API to generate text, stream inference,
            benchmark model performance, and inspect system metrics. The API
            runs locally at <code className="font-mono text-foreground">http://localhost:8000</code>.
          </p>
          <p className="mt-3 text-sm leading-6 text-muted-foreground">
            For the interactive schema and request explorer, open{" "}
            <a
              className="font-medium text-primary underline underline-offset-4"
              href="http://localhost:8000/docs"
              target="_blank"
              rel="noreferrer"
            >
              FastAPI Swagger UI
            </a>
            . The raw OpenAPI document is available at{" "}
            <code className="font-mono text-foreground">/openapi.json</code>.
          </p>
        </header>

        <section className="border-b border-border py-7">
          <h2 className="text-xl font-semibold tracking-tight text-foreground">
            Authentication
          </h2>
          <p className="mt-3 text-sm leading-6 text-muted-foreground">
            Register or log in to receive a bearer token. Send it in the{" "}
            <code className="font-mono text-foreground">Authorization</code>{" "}
            header for protected endpoints. Tokens expire after 30 minutes.
          </p>
          <pre className="mt-4 overflow-x-auto rounded-lg border border-border bg-elevated p-4 font-mono text-xs leading-6 text-secondary-foreground">
            <code>{`Authorization: Bearer <access_token>`}</code>
          </pre>
          <p className="mt-4 text-sm leading-6 text-muted-foreground">
            Benchmark endpoints, <code className="font-mono text-foreground">GET /auth/me</code>,
            and <code className="font-mono text-foreground">POST /engine/model</code>{" "}
            require authentication. Generation, health, model listing, engine
            information, and metrics endpoints are public.
          </p>
        </section>

        <section className="border-b border-border py-7">
          <h2 className="text-xl font-semibold tracking-tight text-foreground">
            API Reference
          </h2>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">
            Select a section to jump to its endpoints.
          </p>
          <ul className="mt-4 grid gap-2 text-sm sm:grid-cols-2">
            {[
              ["generation", "Generation"],
              ["authentication", "Authentication"],
              ["benchmarks", "Benchmarks"],
              ["system", "System and metrics"],
            ].map(([id, title]) => (
              <li key={id}>
                <a
                  href={`#${id}`}
                  className="text-primary underline underline-offset-4 hover:text-foreground"
                >
                  {title}
                </a>
              </li>
            ))}
          </ul>
        </section>

        <EndpointSection
          id="generation"
          title="Generation"
          description="Create a complete response or receive generated text incrementally as NDJSON events."
          endpoints={generationEndpoints}
        />
        <EndpointSection
          id="authentication"
          title="Authentication"
          description="Create an account, exchange credentials for a short-lived bearer token, and retrieve the current account."
          endpoints={authenticationEndpoints}
        />
        <EndpointSection
          id="benchmarks"
          title="Benchmarks"
          description="Run repeated inference requests, stream progress, and manage account-scoped benchmark history."
          endpoints={benchmarkEndpoints}
        />
        <EndpointSection
          id="system"
          title="System and metrics"
          description="Inspect service health, the active model, and live hardware and inference metrics."
          endpoints={systemEndpoints}
        />

        <footer className="border-t border-border pt-6 text-sm text-muted-foreground">
          Need to get back to your workspace?{" "}
          <Link
            to="/"
            className="font-medium text-primary underline underline-offset-4 hover:text-foreground"
          >
            Return to the dashboard
          </Link>
          .
        </footer>
      </main>
    </div>
  );
}
