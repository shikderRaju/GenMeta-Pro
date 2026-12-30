import { useEffect } from "react";
import { TopBar } from "@/components/layout/TopBar";
import { StatusBar } from "@/components/layout/StatusBar";
import { MainWorkspace } from "@/components/workspace/MainWorkspace";
import { ResultsEditorModal } from "@/components/workspace/ResultsEditorModal";
import { ExportCsvModal } from "@/components/modals/ExportCsvModal";
import { ExportCompleteModal } from "@/components/modals/ExportCompleteModal";
import { HistoryModal } from "@/components/modals/HistoryModal";
import { SettingsModal } from "@/components/modals/SettingsModal";
import { HelpModal } from "@/components/modals/HelpModal";
import { AccountModal } from "@/components/modals/AccountModal";
import { NoticeModal } from "@/components/modals/NoticeModal";
import { UpgradeModal } from "@/components/modals/UpgradeModal";
import { ReferModal } from "@/components/modals/ReferModal";
import { ToastContainer } from "@/components/ui/toast";
import { useAppStore } from "@/store/useAppStore";

export default function App() {
  const init = useAppStore((s) => s.init);

  useEffect(() => {
    init();
  }, [init]);

  return (
    <div className="h-screen w-screen flex flex-col bg-background text-foreground overflow-hidden">
      <TopBar />
      <MainWorkspace />
      <StatusBar />

      {/* Modals */}
      <ResultsEditorModal />
      <ExportCsvModal />
      <ExportCompleteModal />
      <HistoryModal />
      <SettingsModal />
      <HelpModal />
      <AccountModal />
      <NoticeModal />
      <UpgradeModal />
      <ReferModal />

      {/* Toast notifications */}
      <ToastContainer />
    </div>
  );
}
