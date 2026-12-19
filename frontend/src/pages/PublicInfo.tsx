import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BookOpen,
  Check,
  Copy,
  Database,
  FileCode2,
  FlaskConical,
  Gauge,
  KeyRound,
  Layers,
  Lock,
  ShieldCheck,
  Terminal,
  Workflow,
} from 'lucide-react';
import { useConnection } from '../context/ConnectionContext';
import { PUBLIC_CONTAINER, PublicLayout } from '../components/PublicLayout';

type PageKind = 'capabilities' | 'sdk-pipelines' | 'governance' | 'documentation';

const CAPABILITY_CARDS = [
  {
    num: '01',
    title: 'Versioned Golden Datasets',
    desc: 'Ingest CSV, JSON, and JSONL benchmarks with strict Pydantic v2 schema enforcement and immutable SHA-256 content-addressed snapshots.',
    spec: 'Pydantic v2 · SHA-256 Snapshots · Immutable Diffs',
    icon: Database,
  },
  {
    num: '02',
    title: 'G-Eval & CoT Judges',
    desc: 'Execute multi-criteria weighted rubrics with deterministic 0.0 temperature and chain-of-thought reasoning traces across OpenAI, Anthropic, Gemini, and Ollama.',
    spec: 'Temperature 0.0 · Weighted Rubrics · Trace Export',
    icon: FlaskConical,
  },
  {
    num: '03',
    title: 'RAG Faithfulness Triad',
    desc: 'Measure context precision, context recall, and sentence-level claim groundedness to surface silent hallucinations before release.',
    spec: 'Span Attribution · Groundedness Score · Citation Audit',
    icon: Layers,
  },
  {
    num: '04',
    title: 'Safety & Policy Guardrails',
    desc: 'Screen outputs for PII leakage, prompt injection, jailbreak susceptibility, and institutional policy violations with automated red-teaming.',
    spec: 'PII Detection · Injection Defense · Policy Gates',
    icon: ShieldCheck,
  },
  {
    num: '05',
    title: 'Regression & Pairwise Benchmarks',
    desc: 'Compare prompt revisions, model upgrades, and retrieval configs side-by-side using Elo rankings, statistical deltas, and CI/CD release gates.',
    spec: 'Pairwise Elo · Side-by-Side Diff · Threshold Gates',
    icon: Gauge,
  },
  {
    num: '06',
    title: 'Async Job Orchestration',
    desc: 'Dispatch high-throughput evaluation batches across priority queues with live SSE progress telemetry, bounded retries, and persistent logs.',
    spec: 'SSE Telemetry · Bounded Retries · Idempotent Runs',
    icon: Terminal,
  },
];

const PIPELINE_SNIPPETS = [
  {
    title: 'Python SDK · G-Eval + RAG Triad',
    filename: 'evaluate_pipeline.py',
    code: `from evalium import EvalForge

client = EvalForge(api_key="ef_ent_...", base_url="https://api.your-domain.com")

# 1. Register an immutable golden dataset snapshot
dataset = client.datasets.create(
    project_id="proj_support_v1",
    name="institutional-rag-v4",
    file_path="./datasets/rag_golden.jsonl",
)

# 2. Execute deterministic G-Eval + RAG Faithfulness Triad
run = client.evaluations.run(
    project_id="proj_support_v1",
    dataset_id=dataset.id,
    judge="geval",
    provider="gemini",
    model="gemini-2.5-pro",
    metrics=["faithfulness", "coherence", "policy_compliance"],
)

print(f"Status: {run.status} | Score: {run.score:.3f}")`,
  },
  {
    title: 'CLI & GitHub Actions Gate',
    filename: '.github/workflows/eval-gate.yml',
    code: `name: Evalium Release Gate
on: [pull_request]

jobs:
  evaluate:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - run: pip install evalium-cli
      - name: Run regression benchmark
        env:
          EVALFORGE_API_URL: \${{ secrets.EVALIUM_API_URL }}
          EVALFORGE_API_KEY: \${{ secrets.EVALIUM_API_KEY }}
        run: |
          evalforge evaluations run \\
            --project "$PROJECT_ID" \\
            --dataset "$DATASET_ID" \\
            --judge rubric \\
            --min-score 0.85`,
  },
];

const GOVERNANCE_PILLARS = [
  {
    title: 'Multi-Tenant Organization & Workspace Isolation',
    desc: 'Projects, datasets, evaluation runs, and API keys are strictly scoped to organization and workspace boundaries with role-based access control (Owner, Admin, Member, Viewer).',
    icon: Lock,
  },
  {
    title: 'Scoped API Keys & OAuth Identity Linking',
    desc: 'Issue SHA-256 hashed workspace API keys with granular read/write scopes and expiration policies, alongside email/password and Google OAuth 2.0 authentication.',
    icon: KeyRound,
  },
  {
    title: 'Immutable Audit Logs & Compliance Policies',
    desc: 'Every dataset upload, evaluation trigger, policy update, and key rotation is recorded in append-only enterprise audit logs for SOC 2 and internal compliance reviews.',
    icon: ShieldCheck,
  },
  {
    title: 'Production Security & Fail-Closed Guards',
    desc: 'Strict CORS origin enforcement, TrustedHostMiddleware validation, security response headers (CSP, X-Frame-Options), rate limiting, and idempotency keys on mutations.',
    icon: Workflow,
  },
];

const DOC_SECTIONS = [
  {
    num: '01',
    title: 'Quickstart & Workspace Auth',
    desc: 'Sign in with email & password, Google OAuth, or a provisioned workspace API key via the X-API-Key header.',
    code: `curl -s "$EVALIUM_API_URL/api/v1/projects" \\
  -H "X-API-Key: $EVALIUM_API_KEY"`,
  },
  {
    num: '02',
    title: 'Dataset Ingestion & Versioning',
    desc: 'Upload CSV, JSON, or JSONL files containing prompt, candidate_output, reference_output, and retrieved_contexts.',
    code: `curl -X POST "$EVALIUM_API_URL/api/v1/datasets/" \\
  -H "X-API-Key: $EVALIUM_API_KEY" \\
  -F "project_id=$PROJECT_ID" \\
  -F "name=support-golden-v1" \\
  -F "file=@./support.csv"`,
  },
  {
    num: '03',
    title: 'RAG & G-Eval Execution',
    desc: 'Trigger deterministic rubric or RAG faithfulness evaluations across OpenAI, Gemini, Anthropic, DeepSeek, or local Ollama.',
    code: `curl -X POST "$EVALIUM_API_URL/api/v1/rag/evaluate" \\
  -H "X-API-Key: $EVALIUM_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{"query":"...","contexts":["..."],"answer":"..."}'`,
  },
  {
    num: '04',
    title: 'Health & Readiness Probes',
    desc: 'Monitor container liveness at /health and database + Redis readiness at /api/v1/ready for load balancers.',
    code: `curl -sf "$EVALIUM_API_URL/health"
curl -sf "$EVALIUM_API_URL/api/v1/ready"`,
  },
];

function CodePanel({ title, filename, code }: { title?: string; filename: string; code: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    navigator.clipboard.writeText(code).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };

  return (
    <div className="bg-white dark:bg-[#11223A] border border-[#E5E7EB] dark:border-[#1E3554] rounded-[8px] overflow-hidden flex flex-col">
      <div className="px-5 py-3 border-b border-[#E5E7EB] dark:border-[#1E3554] flex items-center justify-between gap-4 bg-[#F8FAFC] dark:bg-[#081324]">
        <div className="flex items-center gap-2.5 min-w-0">
          <FileCode2 size={15} className="text-[#2075CC] shrink-0" />
          <span className="text-[12px] font-mono text-[#5B6472] dark:text-slate-300 truncate">
            {title ? `${title} · ${filename}` : filename}
          </span>
        </div>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#115AA4] dark:text-[#60A5FA] hover:underline shrink-0"
        >
          {copied ? <Check size={14} /> : <Copy size={14} />}
          <span>{copied ? 'Copied' : 'Copy'}</span>
        </button>
      </div>
      <pre className="p-5 text-[13px] leading-[1.6] font-mono text-black dark:text-slate-200 bg-white dark:bg-[#11223A] border-0 overflow-x-auto m-0">
        {code}
      </pre>
    </div>
  );
}

export default function PublicInfo({ kind }: { kind: PageKind }) {
  const { connected } = useConnection();

  if (kind === 'documentation') {
    return (
      <PublicLayout>
        {/* Live Video Hero for Documentation */}
        <section className="relative bg-[#0B1A2F] text-white overflow-hidden border-b border-[#1E3554]">
          <video
            autoPlay
            loop
            muted
            playsInline
            preload="auto"
            className="absolute inset-0 w-full h-full object-cover opacity-50 pointer-events-none"
            src="/hero-video.mp4"
          />
          <div
            className="absolute inset-0 pointer-events-none"
            style={{
              background:
                'linear-gradient(105deg, rgba(11, 26, 47, 0.92) 0%, rgba(11, 26, 47, 0.78) 55%, rgba(11, 26, 47, 0.62) 100%)',
            }}
          />

          <div className={`relative z-10 ${PUBLIC_CONTAINER} py-16 lg:py-24`}>
            <div className="inline-flex items-center gap-2 px-3 py-1 mb-6 text-[12px] font-medium tracking-[0.06em] uppercase text-[#93C5FD] bg-[#2075CC]/25 border border-[#2075CC]/50 rounded-[4px]">
              <BookOpen size={14} />
              <span>Platform Documentation</span>
            </div>

            <h1 className="text-[36px] sm:text-[50px] font-normal leading-[1.12] text-white max-w-[22ch]">
              API reference, SDK workflows, and deployment architecture.
            </h1>

            <p className="mt-5 text-[17px] sm:text-[18px] leading-[1.55] text-slate-200 max-w-[60ch]">
              Everything required to ingest golden datasets, run deterministic G-Eval and RAG
              faithfulness audits, and wire Evalium into your CI/CD release gates.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-4">
              <Link
                to={connected ? '/developer' : '/login'}
                className="h-11 px-6 bg-[#2075CC] hover:bg-[#115AA4] text-white text-[14px] font-medium rounded-[4px] inline-flex items-center gap-2 transition-colors"
              >
                <span>{connected ? 'Open developer console' : 'Connect workspace'}</span>
                <ArrowRight size={15} />
              </Link>
              <a
                href="https://github.com/hardikkaurani/Evalium"
                target="_blank"
                rel="noreferrer"
                className="h-11 px-6 bg-transparent hover:bg-white/10 text-white border border-white/35 text-[14px] font-medium rounded-[4px] inline-flex items-center gap-2 transition-colors"
              >
                <span>View GitHub repository</span>
              </a>
            </div>
          </div>
        </section>

        {/* Documentation Guides Grid */}
        <section className="py-16 lg:py-20 bg-white dark:bg-[#0B1A2F]">
          <div className={PUBLIC_CONTAINER}>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {DOC_SECTIONS.map((sec) => (
                <article
                  key={sec.num}
                  className="p-6 bg-white dark:bg-[#11223A] border border-[#E5E7EB] dark:border-[#1E3554] rounded-[8px] flex flex-col justify-between gap-5"
                >
                  <div>
                    <div className="flex items-center justify-between gap-4 mb-3">
                      <h2 className="text-[22px] font-normal text-black dark:text-white">
                        {sec.title}
                      </h2>
                      <span className="text-[12px] font-mono text-[#5B6472] dark:text-slate-400">
                        {sec.num}
                      </span>
                    </div>
                    <p className="text-[14px] leading-[1.55] text-[#5B6472] dark:text-slate-300">
                      {sec.desc}
                    </p>
                  </div>
                  <CodePanel filename={`step-${sec.num}.sh`} code={sec.code} />
                </article>
              ))}
            </div>
          </div>
        </section>
      </PublicLayout>
    );
  }

  if (kind === 'capabilities') {
    return (
      <PublicLayout>
        <section className="py-16 lg:py-20 border-b border-[#E5E7EB] dark:border-[#1E3554] bg-[#F8FAFC] dark:bg-[#081324]">
          <div className={PUBLIC_CONTAINER}>
            <div className="text-[12px] font-medium uppercase tracking-[0.06em] text-[#115AA4] dark:text-[#60A5FA] mb-3">
              Core Capabilities
            </div>
            <h1 className="text-[36px] sm:text-[48px] font-normal leading-[1.12] text-black dark:text-white max-w-[24ch]">
              Structured AI evaluation from dataset snapshot to release gate.
            </h1>
            <p className="mt-4 text-[17px] leading-[1.55] text-[#5B6472] dark:text-slate-300 max-w-[64ch]">
              Evalium unifies deterministic rubric scoring, RAG retrieval attribution, safety
              guardrails, and asynchronous batch execution behind a single versioned API.
            </p>
          </div>
        </section>

        <section className="py-16 lg:py-20 bg-white dark:bg-[#0B1A2F]">
          <div className={PUBLIC_CONTAINER}>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {CAPABILITY_CARDS.map((cap) => {
                const Icon = cap.icon;
                return (
                  <article
                    key={cap.num}
                    className="p-6 bg-white dark:bg-[#11223A] border border-[#E5E7EB] dark:border-[#1E3554] rounded-[8px] flex flex-col justify-between"
                  >
                    <div>
                      <div className="flex items-center justify-between mb-6">
                        <div className="w-10 h-10 rounded-[4px] bg-[#EFF6FF] dark:bg-[#2075CC]/20 text-[#2075CC] dark:text-[#60A5FA] flex items-center justify-center">
                          <Icon size={20} strokeWidth={1.75} />
                        </div>
                        <span className="text-[12px] font-mono text-[#5B6472] dark:text-slate-400">
                          {cap.num}
                        </span>
                      </div>
                      <h2 className="text-[20px] font-normal leading-[1.25] text-black dark:text-white mb-2.5">
                        {cap.title}
                      </h2>
                      <p className="text-[14px] leading-[1.55] text-[#5B6472] dark:text-slate-300">
                        {cap.desc}
                      </p>
                    </div>
                    <div className="mt-6 pt-4 border-t border-[#E5E7EB] dark:border-[#1E3554] text-[12px] font-mono text-[#5B6472] dark:text-slate-400">
                      {cap.spec}
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        </section>
      </PublicLayout>
    );
  }

  if (kind === 'sdk-pipelines') {
    return (
      <PublicLayout>
        <section className="py-16 lg:py-20 border-b border-[#E5E7EB] dark:border-[#1E3554] bg-[#F8FAFC] dark:bg-[#081324]">
          <div className={PUBLIC_CONTAINER}>
            <div className="text-[12px] font-medium uppercase tracking-[0.06em] text-[#115AA4] dark:text-[#60A5FA] mb-3">
              SDK &amp; CI/CD Pipelines
            </div>
            <h1 className="text-[36px] sm:text-[48px] font-normal leading-[1.12] text-black dark:text-white max-w-[24ch]">
              Automate LLM benchmarks on every pull request and prompt change.
            </h1>
            <p className="mt-4 text-[17px] leading-[1.55] text-[#5B6472] dark:text-slate-300 max-w-[64ch]">
              Use the Python, TypeScript, Go, or Java SDKs—or the native CLI—to run reproducible
              evaluations in GitHub Actions and block regressions before production rollout.
            </p>
          </div>
        </section>

        <section className="py-16 lg:py-20 bg-white dark:bg-[#0B1A2F]">
          <div className={`${PUBLIC_CONTAINER} grid grid-cols-1 lg:grid-cols-2 gap-8`}>
            {PIPELINE_SNIPPETS.map((snippet) => (
              <CodePanel
                key={snippet.filename}
                title={snippet.title}
                filename={snippet.filename}
                code={snippet.code}
              />
            ))}
          </div>
        </section>
      </PublicLayout>
    );
  }

  // Governance
  return (
    <PublicLayout>
      <section className="py-16 lg:py-20 border-b border-[#E5E7EB] dark:border-[#1E3554] bg-[#F8FAFC] dark:bg-[#081324]">
        <div className={PUBLIC_CONTAINER}>
          <div className="text-[12px] font-medium uppercase tracking-[0.06em] text-[#115AA4] dark:text-[#60A5FA] mb-3">
            Enterprise Governance &amp; Security
          </div>
          <h1 className="text-[36px] sm:text-[48px] font-normal leading-[1.12] text-black dark:text-white max-w-[24ch]">
            Isolated workspaces, RBAC, and tamper-evident audit trails.
          </h1>
          <p className="mt-4 text-[17px] leading-[1.55] text-[#5B6472] dark:text-slate-300 max-w-[64ch]">
            Built for regulated engineering teams requiring tenant isolation, fail-closed production
            configuration, and complete provenance across every model evaluation.
          </p>
        </div>
      </section>

      <section className="py-16 lg:py-20 bg-white dark:bg-[#0B1A2F]">
        <div className={`${PUBLIC_CONTAINER} grid grid-cols-1 md:grid-cols-2 gap-6`}>
          {GOVERNANCE_PILLARS.map((pillar) => {
            const Icon = pillar.icon;
            return (
              <article
                key={pillar.title}
                className="p-6 bg-white dark:bg-[#11223A] border border-[#E5E7EB] dark:border-[#1E3554] rounded-[8px]"
              >
                <div className="w-10 h-10 rounded-[4px] bg-[#EFF6FF] dark:bg-[#2075CC]/20 text-[#2075CC] dark:text-[#60A5FA] flex items-center justify-center mb-5">
                  <Icon size={20} strokeWidth={1.75} />
                </div>
                <h2 className="text-[20px] font-normal text-black dark:text-white mb-2.5">
                  {pillar.title}
                </h2>
                <p className="text-[14px] leading-[1.55] text-[#5B6472] dark:text-slate-300">
                  {pillar.desc}
                </p>
              </article>
            );
          })}
        </div>
      </section>
    </PublicLayout>
  );
}
