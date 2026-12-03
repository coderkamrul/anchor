import React from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  DraftingRulers,
  MarketingFooter,
  MarketingHeader,
  VertexHandles,
} from "@/components/marketing/MarketingChrome";
import { DOC_TOPICS, getDocBySlug } from "@/lib/docs-content";

export function generateStaticParams() {
  return DOC_TOPICS.map((item) => ({ slug: item.slug }));
}

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const doc = getDocBySlug(slug);
  if (!doc) return { title: "Docs" };
  return {
    title: `${doc.title} — Anchor Docs`,
    description: doc.summary,
    alternates: { canonical: `/docs/${doc.slug}` },
  };
}

export default async function DocArticlePage({ params }) {
  const { slug } = await params;
  const doc = getDocBySlug(slug);
  if (!doc) notFound();

  return (
    <div className="relative min-h-dvh w-full overflow-x-clip bg-[#FCFCF9] text-[#010101] dark:bg-[#000000] dark:text-[#EFEFE4]">
      <MarketingHeader />

      <main className="relative w-full overflow-hidden">
        <DraftingRulers />

        <div className="relative z-10 pt-[100px] lg:pt-[120px] pb-24 lg:pb-36">
          <div className="mx-auto w-full max-w-[1080px] min-[1360px]:max-w-[1321px] px-4 sm:px-7 min-[1360px]:px-0">
            {/* Top Back + Title Architectural Frame matching /docs/[slug] style */}
            <div className="relative flex min-h-[220px] lg:min-h-[280px] flex-col justify-between p-8 sm:p-12 lg:p-14 border border-[#D7D7D6] dark:border-[#222222] bg-[#FCFCF9] dark:bg-[#000000]">
              <VertexHandles topLeft={false} topRight={false} />
              <Link
                href="/docs"
                className="w-fit font-mono text-[12px] tracking-[0.04em] text-[#909090] hover:text-[#010101] dark:hover:text-[#EFEFE4] transition-colors"
              >
                &larr; BACK
              </Link>

              <h1 className="mt-10 text-[32px] sm:text-[42px] lg:text-[48px] font-light leading-[1.05] tracking-[-0.025em] text-[#010101] dark:text-[#EFEFE4]">
                docs /{doc.slug}
                <br />
                <span className="text-[#909090]">{doc.title}</span>
              </h1>
            </div>

            {/* 2-Column Sticky On-This-Page + Guide Content Frame */}
            <div className="relative border-x border-b border-[#D7D7D6] dark:border-[#222222] bg-[#FCFCF9] dark:bg-[#000000] p-8 sm:p-12 lg:p-14">
              <VertexHandles topLeft={false} topRight={false} />
              <div className="grid grid-cols-1 lg:grid-cols-[220px_1fr] gap-10 lg:gap-16">
                {/* Left TOC Column */}
                <aside className="flex flex-col gap-6">
                  <div>
                    <div className="mb-3 font-mono text-[11px] uppercase tracking-[0.06em] text-[#909090]">
                      On this page
                    </div>
                    <nav className="flex flex-col gap-2 text-[14px]">
                      {doc.sections.map((sec) => (
                        <a
                          key={sec.heading}
                          href={`#${sec.heading.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`}
                          className="text-[#5B5B5B] hover:text-[#010101] dark:text-[#909090] dark:hover:text-[#EFEFE4] transition-colors"
                        >
                          {sec.heading}
                        </a>
                      ))}
                    </nav>
                  </div>

                  <div className="border-t border-[#D7D7D6] dark:border-[#222222] pt-5">
                    <div className="mb-3 font-mono text-[11px] uppercase tracking-[0.06em] text-[#909090]">
                      All Topics
                    </div>
                    <div className="flex flex-col gap-1.5 text-[14px]">
                      {DOC_TOPICS.map((item) => (
                        <Link
                          key={item.slug}
                          href={`/docs/${item.slug}`}
                          className={`transition-colors ${
                            item.slug === doc.slug
                              ? "text-[#010101] dark:text-[#EFEFE4] font-medium"
                              : "text-[#909090] hover:text-[#010101] dark:hover:text-[#EFEFE4]"
                          }`}
                        >
                          {item.category}
                        </Link>
                      ))}
                    </div>
                  </div>
                </aside>

                {/* Right Guide Article */}
                <article className="flex flex-col gap-10 max-w-[720px]">
                  <p className="text-[18px] leading-[30px] text-[#010101] dark:text-[#EFEFE4]">
                    {doc.lead}
                  </p>

                  {doc.sections.map((sec) => {
                    const anchor = sec.heading
                      .toLowerCase()
                      .replace(/[^a-z0-9]+/g, "-");
                    return (
                      <section key={sec.heading} id={anchor} className="flex flex-col gap-4">
                        <h2 className="text-[22px] font-normal tracking-[-0.015em] text-[#010101] dark:text-[#EFEFE4]">
                          {sec.heading}
                        </h2>
                        {sec.paragraphs.map((p, idx) => (
                          <p
                            key={idx}
                            className="text-[16px] leading-[28px] text-[#010101]/75 dark:text-[#EFEFE4]/75"
                          >
                            {p}
                          </p>
                        ))}

                        {sec.code && (
                          <div className="mt-2 overflow-hidden rounded-[6px] border border-[#D7D7D6] dark:border-[#222222] bg-[#F5F5F2] dark:bg-[#0D0D0D]">
                            <div className="border-b border-[#D7D7D6] dark:border-[#222222] px-4 py-2 font-mono text-[11px] text-[#909090]">
                              {sec.codeLabel}
                            </div>
                            <pre className="overflow-x-auto p-4 font-mono text-[13px] leading-[1.65] text-[#010101] dark:text-[#EFEFE4]">
                              <code>{sec.code}</code>
                            </pre>
                          </div>
                        )}

                        {sec.table && (
                          <div className="mt-2 overflow-x-auto border-t border-[#D7D7D6] dark:border-[#222222]">
                            <table className="w-full border-collapse text-left text-[14px]">
                              <tbody className="divide-y divide-[#D7D7D6] dark:divide-[#222222]">
                                {sec.table.map((row) => (
                                  <tr key={row.col1}>
                                    <td className="py-3.5 pr-6 font-medium text-[#010101] dark:text-[#EFEFE4]">
                                      {row.col1}
                                    </td>
                                    <td className="py-3.5 pr-6 font-mono text-[13px] text-[#2D6FCD] dark:text-[#81ADEC]">
                                      {row.col2}
                                    </td>
                                    <td className="py-3.5 text-[#5B5B5B] dark:text-[#909090]">
                                      {row.col3}
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        )}
                      </section>
                    );
                  })}
                </article>
              </div>
            </div>
          </div>
        </div>
      </main>

      <MarketingFooter />
    </div>
  );
}
