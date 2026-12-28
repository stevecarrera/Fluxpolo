import { useDocumentHead } from "@/hooks/useDocumentHead";
import { useSiteFonts } from "@/hooks/useSiteFonts";
import { SiteHeader } from "@/components/site/SiteHeader";
import { SiteFooter } from "@/components/site/SiteFooter";
import { StatsSheet } from "@/components/site/StatsSheet";
import { buildBreadcrumbJsonLd, buildCanonicalUrl, buildJsonLdGraph, buildWebPageJsonLd } from "@/lib/seoSchema";
import {
  STATS_SHEET_DESCRIPTION,
  STATS_SHEET_H1,
  STATS_SHEET_PATH,
  STATS_SHEET_TITLE,
  statsSheetBreadcrumbItems,
} from "@/lib/statsSheetContent";

const PrintableStatsSheet = () => {
  useSiteFonts();

  useDocumentHead({
    title: STATS_SHEET_TITLE,
    description: STATS_SHEET_DESCRIPTION,
    canonicalUrl: buildCanonicalUrl(STATS_SHEET_PATH),
    robots: "index, follow",
    jsonLd: buildJsonLdGraph([
      buildWebPageJsonLd({ name: STATS_SHEET_H1, description: STATS_SHEET_DESCRIPTION, path: STATS_SHEET_PATH }),
      buildBreadcrumbJsonLd(statsSheetBreadcrumbItems()),
    ]),
  });

  return (
    <div className="fp-site">
      <SiteHeader />
      <StatsSheet />
      <SiteFooter showContact />
    </div>
  );
};

export default PrintableStatsSheet;
