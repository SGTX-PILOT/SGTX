// TEMPORARY verification page for the World Reference Hub admin tab.
// To be deleted after visual verification of REF-HUB-ADMIN-TAB.
import { AdminControlPanel } from "@/app/_components/cinematic/admin-control-panel";

export default function DevAdminRefHubPreview() {
  return (
    <main className="min-h-screen bg-[#050816] px-4 py-10">
      <div className="max-w-5xl mx-auto">
        <h1 className="text-white text-2xl font-bold mb-6">
          Dev preview · AdminControlPanel · World Reference tab
        </h1>
        <AdminControlPanel />
      </div>
    </main>
  );
}
