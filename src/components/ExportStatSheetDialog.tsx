import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { FileCode2, FileSpreadsheet, Loader2, Printer } from "lucide-react";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { buildPrestoGameXml, downloadXml } from "@/lib/prestoXml";
import { toast } from "sonner";
import { CccaaPrintSheet } from "@/components/CccaaPrintSheet";
import { UnsyncedExportWarning } from "@/components/UnsyncedExportWarning";
import {
  buildCccaaRows,
  downloadCsv,
  downloadXlsx,
  fetchGameSheet,
  fetchSeasonSheet,
  safeFilename,
  type GameSheetData,
  type SheetRow,
} from "@/lib/cccaaExport";


interface ExportStatSheetDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  teamName: string;
  /** Single-game export */
  gameId?: string;
  game?: { opponent?: string; date?: string } | null;
  /** Season export */
  gameIds?: string[];
}

export function ExportStatSheetDialog({
  open,
  onOpenChange,
  teamName,
  gameId,
  game,
  gameIds,
}: ExportStatSheetDialogProps) {
  const [loading, setLoading] = useState<"csv" | "xlsx" | "xml" | "print" | null>(null);
  const [isHome, setIsHome] = useState(true);
  const [printData, setPrintData] = useState<GameSheetData | null>(null);


  const isSeason = !gameId && !!gameIds?.length;

  const baseName = isSeason
    ? `${safeFilename(teamName || "team")}_season_stat_sheet`
    : `${safeFilename(teamName || "team")}_vs_${safeFilename(game?.opponent || "opponent")}_${
        game?.date || ""
      }_stat_sheet`;

  const handleExport = async (format: "csv" | "xlsx") => {
    setLoading(format);
    try {
      let rows: SheetRow[];
      if (isSeason) {
        rows = await fetchSeasonSheet(gameIds!, teamName);
      } else {
        rows = buildCccaaRows(await fetchGameSheet(gameId!, teamName));
      }

      if (!rows.length) {
        toast.error("No stats found to export");
        return;
      }

      if (format === "csv") {
        downloadCsv(rows, `${baseName}.csv`);
      } else {
        downloadXlsx(rows, `${baseName}.xlsx`, isSeason ? "Season" : "Game");
      }

      toast.success("Stat sheet downloaded");
      onOpenChange(false);
    } catch (error) {
      console.error("Stat sheet export failed:", error);
      toast.error("Could not build the stat sheet");
    } finally {
      setLoading(null);
    }
  };

  const handlePrestoXml = async () => {
    setLoading("xml");
    try {
      const xml = await buildPrestoGameXml(gameId!, teamName, { isHome });
      downloadXml(xml, `${baseName.replace(/_stat_sheet$/, "")}_presto.xml`);
      toast.success("Presto box score downloaded");
      onOpenChange(false);
    } catch (error) {
      console.error("Presto XML export failed:", error);
      toast.error("Could not build the Presto box score");
    } finally {
      setLoading(null);
    }
  };

  const handlePrint = async () => {
    setLoading("print");
    try {
      const data = await fetchGameSheet(gameId!, teamName);
      // Close the dialog first so no overlay/scroll lock is active while printing.
      onOpenChange(false);
      setPrintData(data);
    } catch (error) {
      console.error("Stat sheet print failed:", error);
      toast.error("Could not build the stat sheet");
      setLoading(null);
    }
  };



  return (
    <>
    <Dialog open={open} onOpenChange={onOpenChange}>

      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FileSpreadsheet className="h-5 w-5" />
            Export CCCAA Stat Sheet
          </DialogTitle>
          <DialogDescription>
            CCCAA / 3C2A (community college) stat sheet layout for entering results into Presto
            Sports. Includes field stats, goalie stats, the goal and exclusion logs, and the score by quarter.
          </DialogDescription>
        </DialogHeader>

        <UnsyncedExportWarning gameId={gameId} gameIds={gameIds} />

        <div className="grid gap-3 pt-2">
          {!isSeason && gameId && (
            <>
              <Button onClick={handlePrint} disabled={loading !== null}>
                {loading === "print" ? (
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                ) : (
                  <Printer className="h-4 w-4 mr-2" />
                )}
                Print filled-in 3C2A sheet
              </Button>
              <p className="text-xs text-muted-foreground">
                Opens your print dialog; save as PDF if you prefer.
              </p>
            </>
          )}

          <p className="text-xs font-medium pt-1">Raw data</p>
          <Button
            variant="secondary"
            onClick={() => handleExport("csv")}
            disabled={loading !== null}
          >
            {loading === "csv" ? (
              <Loader2 className="h-4 w-4 mr-2 animate-spin" />
            ) : (
              <FileSpreadsheet className="h-4 w-4 mr-2" />
            )}
            Download CSV
          </Button>
          <Button
            variant="secondary"
            onClick={() => handleExport("xlsx")}
            disabled={loading !== null}
          >
            {loading === "xlsx" ? (
              <Loader2 className="h-4 w-4 mr-2 animate-spin" />
            ) : (
              <FileSpreadsheet className="h-4 w-4 mr-2" />
            )}
            Download Excel (.xlsx)
          </Button>
        </div>
      </DialogContent>
    </Dialog>
    {printData && (
      <CccaaPrintSheet
        data={printData}
        filename={baseName}
        onAfterPrint={() => {
          setPrintData(null);
          setLoading(null);
          onOpenChange(false);
        }}
      />
    )}
    </>
  );
}

