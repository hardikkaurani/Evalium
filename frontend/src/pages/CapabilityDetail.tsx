import { useState } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Check, Copy, ExternalLink, FileCode2 } from 'lucide-react';
import { useConnection } from '../context/ConnectionContext';
import { PUBLIC_CONTAINER, PublicLayout } from '../components/PublicLayout';
import { CAPABILITIES, getCapabilityBySlug } from '../data/capabilities';

export default function CapabilityDetail() {
  const { slug } = useParams<{ slug: string }>();
  const { connected } = useConnection();
  const [copied, setCopied] = useState(false);

  const capability = getCapabilityBySlug(slug);
  if (!capability) return <Navigate to="/capabilities" replace />;

  const index = CAPABILITIES.findIndex((c) => c.slug === capability.slug);
  const prevCap = index > 0 ? CAPABILITIES[index - 1] : null;
  const nextCap = index < CAPABILITIES.length - 1 ? CAPABILITIES[index + 1] : null;
  const Icon = capability.icon;

  const copyCode = () => {
    navigator.clipboard.writeText(capability.code).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };

  return (
    <PublicLayout>
      {/* Top Specification Header */}
      <section className="py-14 lg:py-20 border-b border-[#E5E7EB] dark:border-[#1E3554] bg-[#F8FAFC] dark:bg-[#081324]">
        <div className={PUBLIC_CONTAINER}>
          <div className="flex flex-wrap items-center gap-3 text-[13px] text-[#5B6472] dark:text-slate-400 mb-8">
            <Link
              to="/capabilities"
              className="inline-flex items-center gap-1.5 font-medium text-[#115AA4] dark:text-[#60A5FA] hover:underline"
            >
              <ArrowLeft size={14} />
              <span>All capabilities</span>
            </Link>
            <span>/</span>
            <span className="font-mono">
              {capability.num} · {capability.title}
            </span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
            <div className="lg:col-span-8">
              <div className="inline-flex items-center gap-2.5 mb-4">
                <div className="w-9 h-9 rounded-[4px] bg-[#EFF6FF] dark:bg-[#2075CC]/20 text-[#2075CC] dark:text-[#60A5FA] flex items-center justify-center">
                  <Icon size={18} strokeWidth={1.75} />
                </div>
                <span className="text-[12px] font-medium uppercase tracking-[0.06em] text-[#115AA4] dark:text-[#60A5FA]">
                  {capability.eyebrow}
                </span>
              </div>

              <h1 className="text-[36px] sm:text-[48px] font-normal leading-[1.12] text-black dark:text-white">
                {capability.title}
              </h1>

              <p className="mt-5 text-[17px] sm:text-[18px] leading-[1.55] text-[#5B6472] dark:text-slate-300 max-w-[66ch]">
                {capability.overview}
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-4">
                <Link
                  to={connected ? '/overview' : '/login'}
                  className="h-11 px-6 bg-[#2075CC] hover:bg-[#115AA4] text-white text-[14px] font-medium rounded-[4px] inline-flex items-center gap-2 transition-colors"
                >
                  <span>{connected ? 'Open workspace' : 'Launch in workspace'}</span>
                  <ArrowRight size={15} />
                </Link>
                <Link
                  to="/documentation"
                  className="h-11 px-6 bg-white dark:bg-[#11223A] hover:bg-[#EFF6FF] dark:hover:bg-[#162B47] text-black dark:text-white border border-[#E5E7EB] dark:border-[#1E3554] text-[14px] font-medium rounded-[4px] inline-flex items-center gap-2 transition-colors"
                >
                  <span>View API documentation</span>
                </Link>
              </div>
            </div>

            <div className="lg:col-span-4 grid grid-cols-2 gap-4">
              {capability.metrics.map((metric) => (
                <div
                  key={metric.label}
                  className="p-4 bg-white dark:bg-[#11223A] border border-[#E5E7EB] dark:border-[#1E3554] rounded-[8px]"
                >
                  <div className="text-[11px] font-medium uppercase tracking-[0.06em] text-[#5B6472] dark:text-slate-400">
                    {metric.label}
                  </div>
                  <div className="mt-1.5 text-[18px] font-normal text-black dark:text-white">
                    {metric.value}
                  </div>
                  <div className="mt-1 text-[12px] text-[#5B6472] dark:text-slate-400">
                    {metric.note}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Architecture Stages & Code Example */}
      <section className="py-16 lg:py-20 bg-white dark:bg-[#0B1A2F]">
        <div className={`${PUBLIC_CONTAINER} grid grid-cols-1 lg:grid-cols-12 gap-10 items-start`}>
          <div className="lg:col-span-7 space-y-5">
            <div className="mb-6">
              <div className="text-[12px] font-medium uppercase tracking-[0.06em] text-[#115AA4] dark:text-[#60A5FA] mb-2">
                Execution Architecture
              </div>
              <h2 className="text-[28px] font-normal leading-[1.2] text-black dark:text-white">
                How {capability.title} works in production
              </h2>
            </div>

            {capability.architecture.map((stage) => (
              <article
                key={stage.step}
                className="p-6 bg-white dark:bg-[#11223A] border border-[#E5E7EB] dark:border-[#1E3554] rounded-[8px] flex gap-5 items-start"
              >
                <span className="text-[13px] font-mono font-medium px-2.5 py-1 rounded-[4px] bg-[#EFF6FF] dark:bg-[#2075CC]/20 text-[#115AA4] dark:text-[#60A5FA] shrink-0">
                  {stage.step}
                </span>
                <div>
                  <h3 className="text-[18px] font-normal text-black dark:text-white mb-1.5">
                    {stage.title}
                  </h3>
                  <p className="text-[14px] leading-[1.55] text-[#5B6472] dark:text-slate-300">
                    {stage.detail}
                  </p>
                </div>
              </article>
            ))}
          </div>

          <div className="lg:col-span-5 space-y-6">
            <div>
              <div className="text-[12px] font-medium uppercase tracking-[0.06em] text-[#115AA4] dark:text-[#60A5FA] mb-2">
                API &amp; CLI Integration
              </div>
              <h2 className="text-[28px] font-normal leading-[1.2] text-black dark:text-white">
                {capability.codeTitle}
              </h2>
            </div>

            <div className="bg-white dark:bg-[#11223A] border border-[#E5E7EB] dark:border-[#1E3554] rounded-[8px] overflow-hidden">
              <div className="px-5 py-3 border-b border-[#E5E7EB] dark:border-[#1E3554] flex items-center justify-between gap-4 bg-[#F8FAFC] dark:bg-[#081324]">
                <div className="flex items-center gap-2 min-w-0">
                  <FileCode2 size={15} className="text-[#2075CC] shrink-0" />
                  <span className="text-[12px] font-mono text-[#5B6472] dark:text-slate-300 truncate">
                    {capability.codeFilename}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={copyCode}
                  className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#115AA4] dark:text-[#60A5FA] hover:underline shrink-0"
                >
                  {copied ? <Check size={14} /> : <Copy size={14} />}
                  <span>{copied ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
              <pre className="p-5 text-[13px] leading-[1.6] font-mono text-black dark:text-slate-200 bg-white dark:bg-[#11223A] border-0 overflow-x-auto m-0">
                {capability.code}
              </pre>
            </div>
          </div>
        </div>
      </section>

      {/* Authoritative Research & External Documentation */}
      <section className="py-16 lg:py-20 bg-[#F8FAFC] dark:bg-[#081324] border-t border-[#E5E7EB] dark:border-[#1E3554]">
        <div className={PUBLIC_CONTAINER}>
          <div className="mb-10">
            <div className="text-[12px] font-medium uppercase tracking-[0.06em] text-[#115AA4] dark:text-[#60A5FA] mb-2">
              Standards &amp; Research References
            </div>
            <h2 className="text-[28px] font-normal leading-[1.2] text-black dark:text-white">
              Authoritative papers &amp; technical specifications
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {capability.references.map((ref) => (
              <a
                key={ref.url}
                href={ref.url}
                target="_blank"
                rel="noreferrer"
                className="p-6 bg-white dark:bg-[#11223A] border border-[#E5E7EB] dark:border-[#1E3554] hover:border-[#2075CC] dark:hover:border-[#60A5FA] rounded-[8px] flex flex-col justify-between gap-4 transition-colors group"
              >
                <div>
                  <div className="flex items-center justify-between gap-3 mb-3">
                    <span className="text-[12px] font-mono text-[#115AA4] dark:text-[#60A5FA] truncate">
                      {ref.source}
                    </span>
                    <ExternalLink
                      size={15}
                      className="text-[#5B6472] dark:text-slate-400 group-hover:text-[#2075CC] dark:group-hover:text-[#60A5FA] shrink-0"
                    />
                  </div>
                  <h3 className="text-[18px] font-normal leading-[1.3] text-black dark:text-white mb-2">
                    {ref.title}
                  </h3>
                  <p className="text-[14px] leading-[1.5] text-[#5B6472] dark:text-slate-300">
                    {ref.summary}
                  </p>
                </div>
                <span className="text-[13px] font-medium text-[#115AA4] dark:text-[#60A5FA] group-hover:underline">
                  Read external specification →
                </span>
              </a>
            ))}
          </div>

          {/* Previous / Next Capability Navigation */}
          <div className="mt-12 pt-8 border-t border-[#E5E7EB] dark:border-[#1E3554] flex flex-wrap items-center justify-between gap-4">
            {prevCap ? (
              <Link
                to={`/capabilities/${prevCap.slug}`}
                className="inline-flex items-center gap-2 text-[14px] font-medium text-[#115AA4] dark:text-[#60A5FA] hover:underline"
              >
                <ArrowLeft size={15} />
                <span>
                  {prevCap.num} · {prevCap.title}
                </span>
              </Link>
            ) : (
              <span />
            )}

            {nextCap && (
              <Link
                to={`/capabilities/${nextCap.slug}`}
                className="inline-flex items-center gap-2 text-[14px] font-medium text-[#115AA4] dark:text-[#60A5FA] hover:underline ml-auto"
              >
                <span>
                  {nextCap.num} · {nextCap.title}
                </span>
                <ArrowRight size={15} />
              </Link>
            )}
          </div>
        </div>
      </section>
    </PublicLayout>
  );
}
