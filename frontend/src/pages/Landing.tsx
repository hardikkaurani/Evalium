import { useState, useRef } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Check,
  Copy,
  Database,
  FlaskConical,
  Gauge,
  Layers,
  Pause,
  Play,
  ShieldCheck,
  Terminal,
} from 'lucide-react';
import { useConnection } from '../context/ConnectionContext';
import { ThemeControl } from '../layouts/WorkspaceShell';
import { EvaliumLogo } from '../components/EvaliumLogo';

const CAPABILITIES = [
  {
    num: '01',
    title: 'Versioned Datasets',
    desc: 'Ingest CSV, JSON, and JSONL benchmarks with strict schema enforcement, golden references, and SHA-256 content-addressed snapshots.',
    icon: Database,
    spec: 'Pydantic v2 · SHA-256 Snapshots',
  },
  {
    num: '02',
    title: 'G-Eval & LLM Judges',
    desc: 'Execute multi-criteria weighted rubrics with chain-of-thought verification traces across OpenAI, Anthropic, Gemini, and local models.',
    icon: FlaskConical,
    spec: 'CoT Reasoning · Temperature 0.0',
  },
  {
    num: '03',
    title: 'RAG Faithfulness Triad',
    desc: 'Quantify context precision, context recall, and claim groundedness at the sentence level to eliminate silent hallucinations.',
    icon: Layers,
    spec: 'Span Attribution · Hallucination Flags',
  },
  {
    num: '04',
    title: 'Safety & Policy Guardrails',
    desc: 'Screen model outputs against PII leakage, prompt injection, and institutional compliance policies before deployment.',
    icon: ShieldCheck,
    spec: 'Automated Red-Teaming · Audit Trails',
  },
  {
    num: '05',
    title: 'Regression Benchmarking',
    desc: 'Compare prompt revisions and model upgrades side-by-side with statistical significance and automated CI/CD release gates.',
    icon: Gauge,
    spec: 'Pairwise Diff · Threshold Gates',
  },
  {
    num: '06',
    title: 'Async Job Orchestration',
    desc: 'Run high-throughput batch evaluations with live progress telemetry, bounded retries, and persistent workspace storage.',
    icon: Terminal,
    spec: 'Live Telemetry · Idempotent Runs',
  },
];

const SDK_SNIPPET = `from evalium import EvalClient

client = EvalClient(api_key="ef_ent_...")

# 1. Register an immutable golden dataset
dataset = client.datasets.create(
    name="institutional-rag-v4",
    file_path="./datasets/rag_golden.jsonl",
)

# 2. Execute deterministic G-Eval + RAG Triad
run = client.evaluations.create(
    dataset_id=dataset.id,
    judge_model="gemini-2.5-pro",
    metrics=["faithfulness", "coherence", "policy_compliance"],
    temperature=0.0,
)

report = run.wait_for_completion()
print(f"Aggregate Score: {report.score:.3f} | Status: {report.gate_status}")`;

export default function Landing() {
  const { connected } = useConnection();
  const [videoPaused, setVideoPaused] = useState(false);
  const [copied, setCopied] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);

  const toggleVideo = () => {
    const el = videoRef.current;
    if (!el) return;
    if (el.paused) {
      el.play().catch(() => undefined);
      setVideoPaused(false);
    } else {
      el.pause();
      setVideoPaused(true);
    }
  };

  const copySnippet = () => {
    navigator.clipboard.writeText(SDK_SNIPPET).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };

  return (
    <div className="min-h-screen bg-white dark:bg-[#0B1A2F] text-black dark:text-white">
      {/* Top Institutional Navigation */}
      <header className="sticky top-0 z-40 bg-white/95 dark:bg-[#0B1A2F]/95 backdrop-blur-sm border-b border-[#E5E7EB] dark:border-[#1E3554]">
        <div className="max-w-[1320px] mx-auto px-6 lg:px-12 h-[72px] flex items-center justify-between gap-6">
          <Link to="/" className="inline-flex items-center gap-3 shrink-0">
            <EvaliumLogo size={32} variant="tile" />
            <span className="text-[18px] font-medium tracking-[-0.01em] text-black dark:text-white">
              Evalium
            </span>
          </Link>

          <nav className="hidden md:flex items-center gap-8 text-[14px] font-medium text-[#5B6472] dark:text-slate-300">
            <a href="#capabilities" className="hover:text-[#2075CC] transition-colors">
              Capabilities
            </a>
            <a href="#sdk" className="hover:text-[#2075CC] transition-colors">
              SDK &amp; Pipelines
            </a>
            <a href="#governance" className="hover:text-[#2075CC] transition-colors">
              Governance
            </a>
            <a
              href="https://github.com/hardikkaurani/Evalium"
              target="_blank"
              rel="noreferrer"
              className="hover:text-[#2075CC] transition-colors"
            >
              Documentation
            </a>
          </nav>

          <div className="flex items-center gap-3">
            <div className="hidden sm:block">
              <ThemeControl />
            </div>
            <Link
              to={connected ? '/overview' : '/login'}
              className="h-10 px-5 bg-[#2075CC] hover:bg-[#115AA4] text-white text-[14px] font-medium rounded-[4px] inline-flex items-center gap-2 transition-colors"
            >
              <span>{connected ? 'Open workspace' : 'Sign in'}</span>
              <ArrowRight size={15} />
            </Link>
          </div>
        </div>
      </header>

      {/* Full-Bleed Live Video Hero */}
      <section className="relative bg-[#0B1A2F] text-white overflow-hidden border-b border-[#1E3554]">
        <video
          ref={videoRef}
          autoPlay
          loop
          muted
          playsInline
          preload="auto"
          className="absolute inset-0 w-full h-full object-cover opacity-55 pointer-events-none"
          src="/hero-video.mp4"
        />
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'linear-gradient(105deg, rgba(11, 26, 47, 0.90) 0%, rgba(11, 26, 47, 0.74) 55%, rgba(11, 26, 47, 0.58) 100%)',
          }}
        />

        <div className="relative z-10 max-w-[1320px] mx-auto px-6 lg:px-12 pt-20 pb-16 lg:pt-28 lg:pb-24">
          <div className="flex items-center justify-between gap-4 mb-8">
            <span className="inline-flex items-center px-3 py-1 text-[12px] font-medium tracking-[0.06em] uppercase text-[#93C5FD] bg-[#2075CC]/25 border border-[#2075CC]/50 rounded-[4px]">
              Institutional AI Evaluation Platform
            </span>
            <button
              type="button"
              onClick={toggleVideo}
              aria-label={videoPaused ? 'Play background video' : 'Pause background video'}
              className="inline-flex items-center gap-2 px-3 py-1.5 text-[12px] font-medium text-slate-200 bg-white/10 hover:bg-white/15 border border-white/20 rounded-[4px] transition-colors"
            >
              {videoPaused ? <Play size={13} /> : <Pause size={13} />}
              <span>{videoPaused ? 'Play ambient video' : 'Pause video'}</span>
            </button>
          </div>

          <h1 className="text-[40px] sm:text-[56px] font-normal leading-[1.12] tracking-normal text-white max-w-[19ch]">
            Measure model quality with institutional rigor.
          </h1>

          <p className="mt-6 text-[18px] sm:text-[20px] font-normal leading-[1.5] text-slate-200 max-w-[54ch]">
            Versioned golden datasets, deterministic G-Eval judges, and RAG faithfulness telemetry
            engineered for teams shipping production AI.
          </p>

          <div className="mt-10 flex flex-wrap items-center gap-4">
            <Link
              to={connected ? '/overview' : '/login'}
              className="h-12 px-6 bg-[#2075CC] hover:bg-[#115AA4] text-white text-[14px] font-medium rounded-[4px] inline-flex items-center gap-2.5 transition-colors"
            >
              <span>{connected ? 'Go to workspace' : 'Connect workspace'}</span>
              <ArrowRight size={16} />
            </Link>
            <a
              href="#capabilities"
              className="h-12 px-6 bg-transparent hover:bg-white/10 text-white border border-white/35 text-[14px] font-medium rounded-[4px] inline-flex items-center gap-2 transition-colors"
            >
              <span>Explore capabilities</span>
            </a>
          </div>

          {/* Institutional Metrics Bar */}
          <div className="mt-16 pt-8 border-t border-white/15 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
            <div>
              <div className="text-[12px] font-medium uppercase tracking-[0.06em] text-[#93C5FD]">
                Scoring Architecture
              </div>
              <div className="mt-1.5 text-[18px] font-normal text-white">
                G-Eval &amp; CoT Judges
              </div>
              <div className="mt-1 text-[13px] text-slate-300">
                Deterministic 0.0 temperature rubrics
              </div>
            </div>
            <div>
              <div className="text-[12px] font-medium uppercase tracking-[0.06em] text-[#93C5FD]">
                Retrieval Verification
              </div>
              <div className="mt-1.5 text-[18px] font-normal text-white">
                RAG Faithfulness Triad
              </div>
              <div className="mt-1 text-[13px] text-slate-300">
                Sentence-level citation grounding
              </div>
            </div>
            <div>
              <div className="text-[12px] font-medium uppercase tracking-[0.06em] text-[#93C5FD]">
                Data Provenance
              </div>
              <div className="mt-1.5 text-[18px] font-normal text-white">SHA-256 Snapshots</div>
              <div className="mt-1 text-[13px] text-slate-300">
                Immutable golden dataset versions
              </div>
            </div>
            <div>
              <div className="text-[12px] font-medium uppercase tracking-[0.06em] text-[#93C5FD]">
                Provider Agnostic
              </div>
              <div className="mt-1.5 text-[18px] font-normal text-white">Multi-Model Routing</div>
              <div className="mt-1 text-[13px] text-slate-300">
                Gemini, OpenAI, Anthropic &amp; Ollama
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Capabilities Grid */}
      <section id="capabilities" className="py-20 lg:py-28 bg-white dark:bg-[#0B1A2F]">
        <div className="max-w-[1320px] mx-auto px-6 lg:px-12">
          <div className="max-w-[660px] mb-14">
            <div className="text-[12px] font-medium uppercase tracking-[0.06em] text-[#2075CC] mb-3">
              Core Capabilities
            </div>
            <h2 className="text-[33px] sm:text-[43px] font-normal leading-[1.08] text-black dark:text-white">
              Structured evaluation from dataset to release gate.
            </h2>
            <p className="mt-4 text-[16px] leading-[1.5] text-[#5B6472] dark:text-slate-300">
              Every evaluation run is isolated, reproducible, and backed by persistent audit logs.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {CAPABILITIES.map((cap) => {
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
                    <h3 className="text-[20px] font-normal leading-[1.25] text-black dark:text-white mb-2.5">
                      {cap.title}
                    </h3>
                    <p className="text-[14px] leading-[1.5] text-[#5B6472] dark:text-slate-300">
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

      {/* SDK & Pipeline Section */}
      <section
        id="sdk"
        className="py-20 lg:py-28 bg-[#F8FAFC] dark:bg-[#081324] border-y border-[#E5E7EB] dark:border-[#1E3554]"
      >
        <div className="max-w-[1320px] mx-auto px-6 lg:px-12 grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
          <div className="lg:col-span-5">
            <div className="text-[12px] font-medium uppercase tracking-[0.06em] text-[#2075CC] mb-3">
              Developer Workflow
            </div>
            <h2 className="text-[33px] font-normal leading-[1.15] text-black dark:text-white">
              Integrate evaluation directly into your CI/CD pipeline.
            </h2>
            <p className="mt-4 text-[16px] leading-[1.5] text-[#5B6472] dark:text-slate-300">
              Trigger deterministic rubric runs from Python or REST APIs, inspect token-level judge
              reasoning in the workspace, and enforce quality thresholds before merging.
            </p>
            <div className="mt-8 flex flex-wrap gap-4">
              <Link
                to={connected ? '/developer' : '/login'}
                className="h-12 px-6 bg-[#2075CC] hover:bg-[#115AA4] text-white text-[14px] font-medium rounded-[4px] inline-flex items-center gap-2 transition-colors"
              >
                <span>Get workspace API key</span>
                <ArrowRight size={15} />
              </Link>
            </div>
          </div>

          <div className="lg:col-span-7">
            <div className="bg-white dark:bg-[#11223A] border border-[#E5E7EB] dark:border-[#1E3554] rounded-[8px] overflow-hidden">
              <div className="px-5 py-3 border-b border-[#E5E7EB] dark:border-[#1E3554] flex items-center justify-between bg-[#F8FAFC] dark:bg-[#0B1A2F]">
                <span className="text-[12px] font-mono text-[#5B6472] dark:text-slate-400">
                  evaluate_pipeline.py
                </span>
                <button
                  type="button"
                  onClick={copySnippet}
                  className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#115AA4] dark:text-[#60A5FA] hover:underline"
                >
                  {copied ? <Check size={14} /> : <Copy size={14} />}
                  <span>{copied ? 'Copied' : 'Copy snippet'}</span>
                </button>
              </div>
              <pre className="p-6 text-[13px] leading-[1.6] font-mono text-black dark:text-slate-200 bg-white dark:bg-[#11223A] border-0 overflow-x-auto">
                {SDK_SNIPPET}
              </pre>
            </div>
          </div>
        </div>
      </section>

      {/* Governance & CTA Section */}
      <section id="governance" className="py-20 lg:py-24 bg-white dark:bg-[#0B1A2F]">
        <div className="max-w-[1320px] mx-auto px-6 lg:px-12 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-8">
          <div className="max-w-[600px]">
            <h2 className="text-[33px] font-normal leading-[1.15] text-black dark:text-white">
              Ready to standardize your AI evaluation?
            </h2>
            <p className="mt-3 text-[16px] leading-[1.5] text-[#5B6472] dark:text-slate-300">
              Sign in with Google, email credentials, or a provisioned workspace API key to launch
              your first evaluation run.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <Link
              to={connected ? '/overview' : '/login'}
              className="h-12 px-6 bg-[#2075CC] hover:bg-[#115AA4] text-white text-[14px] font-medium rounded-[4px] inline-flex items-center gap-2 transition-colors"
            >
              <span>{connected ? 'Open workspace' : 'Sign in to Evalium'}</span>
              <ArrowRight size={16} />
            </Link>
          </div>
        </div>
      </section>

      {/* Institutional Footer */}
      <footer className="border-t border-[#E5E7EB] dark:border-[#1E3554] bg-white dark:bg-[#0B1A2F] py-10">
        <div className="max-w-[1320px] mx-auto px-6 lg:px-12 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
          <div className="flex items-center gap-3">
            <EvaliumLogo size={28} variant="tile" />
            <span className="text-[14px] font-medium text-black dark:text-white">Evalium</span>
            <span className="text-[13px] text-[#5B6472] dark:text-slate-400">
              · Institutional AI Evaluation Infrastructure
            </span>
          </div>
          <div className="flex items-center gap-6 text-[13px] text-[#5B6472] dark:text-slate-400">
            <Link to="/login" className="hover:text-[#2075CC] transition-colors">
              Sign in
            </Link>
            <a
              href="https://github.com/hardikkaurani/Evalium"
              target="_blank"
              rel="noreferrer"
              className="hover:text-[#2075CC] transition-colors"
            >
              GitHub
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
